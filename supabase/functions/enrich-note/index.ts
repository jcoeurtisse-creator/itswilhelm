// supabase/functions/enrich-note/index.ts
//
// Version Gemini (Google AI Studio) — gratuit sans carte bancaire, avec vision.
// Récupère ta clé sur https://aistudio.google.com/apikey puis :
//   supabase secrets set GEMINI_API_KEY=...
//
// Entrée  : { title, transcription, freeText, images: [{id, label, dataUrl}] }
// Sortie  : { title, sections: [{ heading, text, photoIds: string[] }] }

import { serve } from "https://deno.land/std@0.203.0/http/server.ts";

const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
const MODEL = "gemini-2.5-flash"; // rapide, gratuit, multimodal

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface IncomingImage {
  id: string;
  label: string;
  dataUrl: string; // "data:image/jpeg;base64,...."
}

interface EnrichRequest {
  title?: string;
  transcription?: string;
  freeText?: string;
  images: IncomingImage[];
}

function parseDataUrl(
  dataUrl: string,
): { mimeType: string; base64: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  try {
    if (!GEMINI_API_KEY) {
      return new Response(
        JSON.stringify({
          error:
            "GEMINI_API_KEY n'est pas configurée dans les secrets Supabase.",
        }),
        {
          status: 500,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        },
      );
    }

    const { title, transcription, freeText, images }: EnrichRequest = await req
      .json();

    if (!transcription && !freeText && (!images || images.length === 0)) {
      return new Response(
        JSON.stringify({
          error: "Aucun contenu à enrichir (ni audio, ni texte, ni photo).",
        }),
        {
          status: 400,
          headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
        },
      );
    }

    // ── Construction des "parts" Gemini ─────────────────────────────────
    // Format natif Gemini : chaque photo = { inline_data: { mime_type, data } }
    // On insère un petit texte juste avant chaque image pour que le modèle
    // sache quel id lui correspond (Gemini ne renvoie pas les images, donc
    // c'est notre seul moyen de faire le lien texte <-> image).
    const parts: any[] = [];

    parts.push({
      text: `Titre actuel de la note : ${title || "(sans titre)"}\n\n` +
        `Transcription audio (dictée sur le terrain) :\n${
          transcription || "(aucune)"
        }\n\n` +
        `Texte libre déjà présent dans la note :\n${
          freeText || "(aucun)"
        }\n\n` +
        `Voici ${images.length} photo(s) prise(s) durant la visite. Pour chacune, l'id exact à ` +
        `réutiliser est indiqué juste avant l'image, dans l'ordre.`,
    });

    for (const img of images) {
      const parsed = parseDataUrl(img.dataUrl);
      if (!parsed) continue;
      parts.push({
        text: `Photo id="${img.id}" (label existant: "${img.label}")`,
      });
      parts.push({
        inlineData: { mimeType: parsed.mimeType, data: parsed.base64 },
      });
    }

    parts.push({
      text:
        "Tâche : à partir de la transcription, du texte libre et des photos ci-dessus, produis un " +
        "compte-rendu de visite de terrain structuré par thème (ex: signalétique, espaces verts, " +
        "voirie, sécurité/infrastructures, etc. — adapte les thèmes au contenu réel, n'utilise pas " +
        "cette liste si elle ne correspond pas).\n\n" +
        "Pour chaque section :\n" +
        "- un titre court (heading)\n" +
        "- un texte de diagnostic rédigé en français professionnel, synthétisant ce qui a été dit et " +
        "  vu sur les photos concernées (2 à 5 phrases)\n" +
        "- la liste des ids de photos qui illustrent cette section (photoIds), dans l'ordre où elles " +
        "  doivent apparaître\n\n" +
        "Toute photo fournie doit être classée dans exactement une section. N'invente aucun id de " +
        "photo qui ne t'a pas été donné.\n\n" +
        "CRITIQUE : Réponds UNIQUEMENT avec un objet JSON strictement valide, au format exact :\n" +
        `{"title": "...", "sections": [{"heading": "...", "text": "...", "photoIds": ["..."]}]}\n\n` +
        "RÈGLE ABSOLUE POUR LE JSON : N'insère JAMAIS de retours à la ligne réels (sauts de ligne littéraux) à " +
        "l'intérieur des valeurs texte de ton JSON. Si tu as besoin de faire un saut de ligne dans le texte d'un diagnostic, " +
        "utilise obligatoirement les caractères échappés '\\n'. Le non-respect de cette règle provoquera un crash de l'application.",
    });

    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${GEMINI_API_KEY}`;

    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 8192, // 2000 était trop bas → JSON tronqué avec beaucoup de photos
          responseMimeType: "application/json", // force une sortie JSON valide côté Gemini
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Gemini API error (${response.status}): ${errText}`);
    }

    const data = await response.json();
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) throw new Error("Réponse vide du modèle.");

    // Nettoyage défensif au cas où le modèle entoure quand même le JSON de ```json fences
    let cleaned = rawText.replace(/```json|```/g, "").trim();
    let parsed;
    
    try {
      parsed = JSON.parse(cleaned);
    } catch (parseError: any) {
      console.warn("Échec du parsing JSON natif, tentative de nettoyage agressif (Unterminated string)...", parseError.message);
      // Remplace tous les sauts de ligne littéraux par des espaces. 
      // Les \n échappés (\\n) resteront intacts, et le JSON deviendra une seule ligne valide.
      cleaned = cleaned.replace(/\n/g, " ");
      try {
        parsed = JSON.parse(cleaned);
      } catch (finalError: any) {
        throw new Error(`SyntaxError JSON: ${finalError.message}. Le modèle a renvoyé un texte invalide. RAW: ${rawText}`);
      }
    }

    // Garde-fou : s'assurer que chaque photo fournie est bien classée quelque part.
    const usedIds = new Set(
      (parsed.sections || []).flatMap((s: any) => s.photoIds || []),
    );
    const orphanIds = images.map((i) => i.id).filter((id) => !usedIds.has(id));
    if (orphanIds.length > 0) {
      parsed.sections = parsed.sections || [];
      parsed.sections.push({
        heading: "Autres photos",
        text: "",
        photoIds: orphanIds,
      });
    }

    return new Response(JSON.stringify(parsed), {
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("enrich-note error:", err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }
});
