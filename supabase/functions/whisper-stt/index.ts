// Use the modern Deno.serve instead of std/http/server
import "@supabase/functions-js/edge-runtime.d.ts"

console.log("Whisper STT function started");

const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY");

Deno.serve(async (req) => {
  // Handle CORS
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers });
  }

  try {
    console.log("Request received:", req.method);

    if (!GROQ_API_KEY) {
      console.error("GROQ_API_KEY is missing");
      return new Response(
        JSON.stringify({ error: 'La clé GROQ_API_KEY n\'est pas configurée dans les secrets Supabase.' }),
        { status: 500, headers: { ...headers, 'Content-Type': 'application/json' } }
      );
    }

    const contentType = req.headers.get('content-type') || '';
    console.log("Content-Type:", contentType);

    let formData;
    try {
      formData = await req.formData();
    } catch (err) {
      console.error("Error parsing form data:", err);
      return new Response(
        JSON.stringify({ error: 'Erreur lors de la lecture des données envoyées (form-data).', details: err.message }),
        { status: 400, headers: { ...headers, 'Content-Type': 'application/json' } }
      );
    }

    const audioFile = formData.get('file');

    if (!audioFile || !(audioFile instanceof File)) {
      console.error("No file found in formData");
      return new Response(
        JSON.stringify({ error: 'Aucun fichier audio n\'a été reçu.' }),
        { status: 400, headers: { ...headers, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Processing file: ${audioFile.name}, size: ${audioFile.size}`);

    const groqFormData = new FormData();
    groqFormData.append('file', audioFile);
    groqFormData.append('model', 'whisper-large-v3');
    groqFormData.append('response_format', 'srt');

    console.log("Calling Groq API (SRT format)...");
    const groqResponse = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${GROQ_API_KEY}`,
      },
      body: groqFormData,
    });

    if (!groqResponse.ok) {
      const errorData = await groqResponse.json();
      console.error('Groq error:', errorData);
      return new Response(
        JSON.stringify({ error: 'Erreur de l\'API Groq', details: errorData }),
        { status: groqResponse.status, headers: { ...headers, 'Content-Type': 'application/json' } }
      );
    }

    const transcription = await groqResponse.text();
    console.log('Transcription successful');
    
    return new Response(
      JSON.stringify({ text: transcription }),
      { headers: { ...headers, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Global error:', error);
    return new Response(
      JSON.stringify({ error: 'Erreur interne du serveur', details: error.message }),
      { status: 500, headers: { ...headers, 'Content-Type': 'application/json' } }
    );
  }
});
