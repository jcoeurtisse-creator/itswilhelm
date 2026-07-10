import React, { useState, useEffect, useRef } from 'react';
import { 
  StyleSheet, 
  View, 
  Text,
  TextInput, 
  TouchableOpacity, 
  KeyboardAvoidingView, 
  Platform,
  ScrollView,
  Keyboard,
  ActivityIndicator,
  Modal,
  Dimensions,
  Share
} from 'react-native';
import { Image } from 'expo-image';
import Animated, { LinearTransition, FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { 
  ArrowLeft, 
  MoreVertical, 
  Camera, 
  Mic, 
  CheckCircle2,
  Pin,
  Shirt,
  Share2,
  AlarmClock,
  FolderOutput,
  Trash2,
  Undo,
  Redo,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Outdent,
  Indent,
  ListOrdered,
  List,
  CheckSquare,
  AlignLeft,
  AlignRight,
  Image as ImageIcon
} from 'lucide-react-native';
import { useRouter } from 'expo-router';
import Dropdown from '@/components/Dropdown';
import { Ionicons } from '@expo/vector-icons';
import { RichEditor, actions } from 'react-native-pell-rich-editor';
import { RecordingBottomSheet } from '@/components/RecordingBottomSheet';
import { AudioTranscriptionBottomSheet } from '@/components/AudioTranscriptionBottomSheet';
import { supabase } from '@/lib/supabase';
import * as ImagePicker from 'expo-image-picker';

// ─────────────────────────────────────────────────────────────
// Icône waveform custom
// ─────────────────────────────────────────────────────────────
const CustomWaveformIcon = () => (
  <View style={styles.customWaveform}>
    <View style={[styles.waveBar, { height: 4 }]} />
    <View style={[styles.waveBar, { height: 10 }]} />
    <View style={[styles.waveBar, { height: 16 }]} />
    <View style={[styles.waveBar, { height: 10 }]} />
    <View style={[styles.waveBar, { height: 4 }]} />
  </View>
);

// ─────────────────────────────────────────────────────────────
// Script WebView injecté au démarrage de l'éditeur
// Séparé ici pour lisibilité et maintenance facile
// ─────────────────────────────────────────────────────────────
const EDITOR_INIT_SCRIPT = `
(function() {

  // ── 1. SCROLL-LOCK : désactive le scroll interne de la WebView ──────────
  // On ne touche PAS à overflow ici — on le gère dynamiquement dans reportHeight
  document.documentElement.style.height = 'auto';
  document.body.style.height = 'auto';

  // ── 2. FLAGS & STATE ────────────────────────────────────────────────────
  var _lastReportedHeight = 0;
  var _measureDebounceTimer = null;

  // ── 3. MESURE DE HAUTEUR ────────────────────────────────────────────────
  // Lit scrollHeight directement sur .pell-content (l'élément enfant).
  // Pas de modification d'overflow → zéro reflow global, zéro risque de
  // perte de focus clavier ou de saut de curseur pendant la frappe.
  function reportHeight() {
    var editorContent = document.querySelector('.pell-content');
    if (!editorContent) return;

    // scrollHeight de l'élément lui-même = vraie hauteur du contenu,
    // même si overflow:hidden est actif sur les parents.
    var h = Math.max(editorContent.scrollHeight, editorContent.offsetHeight);
    if (h < 150) h = 150;

    if (h > 0 && h !== _lastReportedHeight) {
      _lastReportedHeight = h;
      window.ReactNativeWebView.postMessage(
        JSON.stringify({ type: 'HEIGHT_UPDATE', height: h })
      );
    }
  }

  // Debounce léger : évite de spammer en rafale sans bloquer l'UX
  function scheduleMeasure(delay) {
    if (_measureDebounceTimer) clearTimeout(_measureDebounceTimer);
    _measureDebounceTimer = setTimeout(reportHeight, delay !== undefined ? delay : 20);
  }

  // Exposé globalement pour que le onload des images puisse l'appeler
  window.scheduleMeasure = scheduleMeasure;

  // ── 4. RESIZEOBSERVER ───────────────────────────────────────────────────
  // Observer .pell-content directement : se déclenche dès que le contenu grandit
  var editorContentEl = document.querySelector('.pell-content');
  if (typeof ResizeObserver !== 'undefined' && editorContentEl) {
    var ro = new ResizeObserver(function() { scheduleMeasure(30); });
    ro.observe(editorContentEl);
  } else {
    setInterval(reportHeight, 300);
  }

  // Mesures initiales de démarrage
  reportHeight();
  setTimeout(reportHeight, 100);
  setTimeout(reportHeight, 400);

  // ── 5. SAUVEGARDE / RESTAURATION DU CURSEUR ────────────────────────────
  // Utilisé par groupAdjacentImages pour ne pas perdre la position du curseur
  function saveCursor() {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    try {
      var range = sel.getRangeAt(0);
      return {
        startContainer: range.startContainer,
        startOffset: range.startOffset,
        endContainer: range.endContainer,
        endOffset: range.endOffset
      };
    } catch(e) { return null; }
  }

  function restoreCursor(saved) {
    if (!saved) return;
    try {
      var range = document.createRange();
      range.setStart(saved.startContainer, saved.startOffset);
      range.setEnd(saved.endContainer, saved.endOffset);
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    } catch(e) {}
  }

  // Vérifie si le curseur est actuellement dans un élément donné
  function isCursorInside(el) {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return false;
    try {
      return el.contains(sel.getRangeAt(0).commonAncestorContainer);
    } catch(e) { return false; }
  }

  // ── 6. STRIKETHROUGH SUR CHECKBOXES ────────────────────────────────────
  function applyStrikethroughs() {
    var checkboxes = document.querySelectorAll('input[type="checkbox"]');
    checkboxes.forEach(function(cb) {
      var li = cb.closest('li');
      if (!li) return;
      var isChecked = cb.checked || cb.hasAttribute('checked');
      if (isChecked) {
        li.style.textDecoration = 'line-through';
        li.style.color = '#8E8E93';
      } else {
        li.style.textDecoration = '';
        li.style.color = '';
      }
    });
  }

  // ── 7. TRAILING LINE ─────────────────────────────────────────────────────
  // Garantit qu'il y a toujours une ligne vide après une liste
  function ensureTrailingLine() {
    var editorEl = document.querySelector('.pell-content');
    if (!editorEl) return;
    var children = editorEl.children;
    if (children.length === 0) return;
    var lastElement = children[children.length - 1];
    if (!lastElement) return;
    var isList = lastElement.tagName === 'OL' || 
                 lastElement.tagName === 'UL' || 
                 (lastElement.classList && lastElement.classList.contains('x-todo'));
    var containsList = lastElement.querySelector &&
                       lastElement.querySelector('ol.x-todo, ul.x-todo, ul, ol') !== null;
    if (isList || containsList) {
      var div = document.createElement('div');
      div.innerHTML = '<br>';
      editorEl.appendChild(div);
    }
  }

  // ── 8. GROUPADJACENTIMAGES ───────────────────────────────────────────────
  // Regroupe les images adjacentes sous forme de grille CSS Grid 2x2.
  // Gère l'affichage deux par deux, préservant la taille identique pour la
  // 3e image et laissant la place pour une 4e, etc.
  // PROTECTIONS :
  //   - Sauvegarde le curseur avant, restaure après.
  //   - Aplatit les grilles existantes pour recalculer le groupe de façon fluide.
  window.groupAdjacentImages = function() {
    var editor = document.querySelector('.pell-content');
    if (!editor) return;

    // Sauvegarde du curseur
    var savedCursor = saveCursor();

    // 0. Aplatir toutes les grilles existantes pour recalculer le regroupement
    var existingGrids = Array.from(editor.querySelectorAll('.note-image-grid'));
    existingGrids.forEach(function(grid) {
      var blocksInGrid = Array.from(grid.querySelectorAll('.note-image-block'));
      blocksInGrid.forEach(function(b) {
        grid.parentNode.insertBefore(b, grid);
      });
      grid.remove();
    });

    // 1. Déplacer les blocs image hors de leurs wrappers <p> ou <div> vides
    //    UNIQUEMENT si ces wrappers ne contiennent QUE l'image (pas de texte)
    var blocks = Array.from(editor.querySelectorAll('.note-image-block'));
    blocks.forEach(function(block) {
      var parent = block.parentElement;
      if (!parent) return;
      var isEmptyWrapper = parent !== editor &&
                           !parent.classList.contains('note-image-grid') &&
                           parent.children.length === 1 &&
                           parent.textContent.trim() === '';
      if (isEmptyWrapper) {
        parent.parentNode.insertBefore(block, parent);
        parent.remove();
      }
    });

    // 2. Grouper les images directement enfants de l'éditeur qui sont adjacentes
    var rootBlocks = Array.from(
      editor.querySelectorAll(':scope > .note-image-block')
    );
    if (rootBlocks.length === 0) {
      restoreCursor(savedCursor);
      return;
    }

    for (var i = 0; i < rootBlocks.length; i++) {
      var block = rootBlocks[i];

      // Ne pas regrouper si le curseur est dans ce bloc
      if (isCursorInside(block)) continue;

      // Collecter les blocs adjacents (en sautant les séparateurs vides)
      var adjacentBlocks = [block];
      var next = block.nextElementSibling;
      while (next) {
        if (next.classList && next.classList.contains('note-image-block')) {
          if (isCursorInside(next)) break;
          adjacentBlocks.push(next);
          next = next.nextElementSibling;
        } else if (
          next.tagName === 'BR' ||
          (next.tagName === 'DIV' && (next.innerHTML === '<br>' || next.textContent.trim() === '')) ||
          (next.tagName === 'P' && (next.innerHTML === '<br>' || next.textContent.trim() === ''))
        ) {
          var temp = next;
          next = next.nextElementSibling;
          temp.remove();
        } else {
          break;
        }
      }

      if (adjacentBlocks.length > 1) {
        // Créer la grille CSS Grid (2 colonnes égales)
        var grid = document.createElement('div');
        grid.className = 'note-image-grid';
        grid.setAttribute('contenteditable', 'false');
        grid.style.cssText = [
          'display:grid',
          'grid-template-columns:repeat(2, 1fr)',
          'align-items:start',
          'gap:12px',
          'width:100%',
          'margin:16px 0',
          'clear:both'
        ].join(' !important;') + ' !important;';

        block.parentNode.insertBefore(grid, block);

        adjacentBlocks.forEach(function(b) {
          b.style.cssText = [
            'width:100%',
            'margin:0',
            'position:relative',
            'display:flex',
            'flex-direction:column'
          ].join(' !important;') + ' !important;';

          var innerDiv = b.querySelector('.image-wrapper');
          if (innerDiv) {
            innerDiv.style.cssText = [
              'width:100%',
              'aspect-ratio:1/1',
              'position:relative',
              'overflow:hidden',
              'border-radius:16px'
            ].join(' !important;') + ' !important;';
          }

          var img = b.querySelector('img');
          if (img) {
            img.style.cssText = [
              'width:100%',
              'height:100%',
              'object-fit:cover',
              'border-radius:16px',
              'display:block'
            ].join(' !important;') + ' !important;';
          }

          var labelDiv = b.querySelector('.image-label');
          if (labelDiv) {
            labelDiv.style.cssText = [
              'margin-top:8px',
              'text-align:left',
              'width:100%',
              'word-break:break-word',
              'white-space:normal'
            ].join(' !important;') + ' !important;';
            var labelSpan = labelDiv.querySelector('span');
            if (labelSpan) {
              labelSpan.style.cssText = 'color:#E5E5EA !important;font-size:14px !important;font-weight:500 !important;font-family:-apple-system,sans-serif !important;line-height:1.3 !important;';
            }
          }

          grid.appendChild(b);
        });

        // S'assurer qu'il y a un <p> après la grille pour écrire
        var gridNext = grid.nextElementSibling;
        if (!gridNext || (gridNext.tagName !== 'P' && gridNext.tagName !== 'DIV')) {
          var spacer = document.createElement('p');
          spacer.innerHTML = '<br>';
          grid.parentNode.insertBefore(spacer, grid.nextSibling);
        }

        i += adjacentBlocks.length - 1;
      }
    }

    // Restaurer le curseur
    restoreCursor(savedCursor);

    // Mesure de hauteur après regroupement
    scheduleMeasure(100);
  };

  // ── 9. UNGROUPLONEIMAGES ─────────────────────────────────────────────────
  // Dégroupe une grille qui n'a plus qu'une image (après suppression)
  window.ungroupLoneImages = function() {
    var grids = Array.from(document.querySelectorAll('.note-image-grid'));
    grids.forEach(function(grid) {
      var children = Array.from(grid.querySelectorAll('.note-image-block'));
      if (children.length <= 1) {
        children.forEach(function(b) {
          b.style.cssText = [
            'margin:16px 0',
            'display:flex',
            'flex-direction:column',
            'align-items:center',
            'clear:both',
            'width:100%',
            'position:relative'
          ].join(' !important;') + ' !important;';

          var innerDiv = b.querySelector('.image-wrapper');
          if (innerDiv) {
            innerDiv.style.cssText = [
              'position:relative',
              'width:100%',
              'height:auto',
              'min-height:auto'
            ].join(' !important;') + ' !important;';
          }

          var img = b.querySelector('img');
          if (img) {
            img.style.cssText = [
              'width:100%',
              'height:auto',
              'max-height:none',
              'max-width:100%',
              'object-fit:contain',
              'border-radius:16px',
              'display:block'
            ].join(' !important;') + ' !important;';
          }

          var labelDiv = b.querySelector('.image-label');
          if (labelDiv) {
            labelDiv.style.cssText = [
              'margin-top:8px',
              'width:100%',
              'text-align:left',
              'word-break:break-word',
              'white-space:normal'
            ].join(' !important;') + ' !important;';
            var labelSpan = labelDiv.querySelector('span');
            if (labelSpan) {
              labelSpan.style.cssText = 'color:#FFFFFF !important;font-size:15px !important;font-weight:500 !important;font-family:-apple-system,sans-serif !important;line-height:1.3 !important;';
            }
          }

          if (grid.parentNode) {
            grid.parentNode.insertBefore(b, grid);
          }
        });
        grid.remove();
        scheduleMeasure(100);
      }
    });
  };

  // ── 10. FOCUS APRÈS UN ÉLÉMENT ───────────────────────────────────────────
  // Place le curseur dans le <p> qui suit l'image ou la grille.
  // Robuste : crée le <p> s'il n'existe pas, retry si besoin.
  window.focusAfterElement = function(elementId) {
    function doFocus(attempts) {
      var el = document.getElementById(elementId);
      if (!el) {
        if (attempts > 0) setTimeout(function() { doFocus(attempts - 1); }, 100);
        return;
      }

      // Si l'image est dans une grille, on cible la grille
      if (el.parentElement && el.parentElement.classList.contains('note-image-grid')) {
        el = el.parentElement;
      }

      // Chercher ou créer le <p> suivant
      var next = el.nextElementSibling;
      if (!next || (next.tagName !== 'P' && next.tagName !== 'DIV')) {
        next = document.createElement('p');
        next.innerHTML = '<br>';
        if (el.parentNode) {
          el.parentNode.insertBefore(next, el.nextSibling);
        }
      }

      // Placer le curseur
      setTimeout(function() {
        try {
          var range = document.createRange();
          var sel = window.getSelection();
          // Si le <p> contient un <br>, on cible le <br>
          var target = (next.firstChild && next.firstChild.nodeName === 'BR')
            ? next
            : next;
          range.setStart(target, 0);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
          var editorEl = document.querySelector('.pell-content');
          if (editorEl) editorEl.focus();
        } catch(e) {
          if (attempts > 0) setTimeout(function() { doFocus(attempts - 1); }, 100);
        }
      }, 80);
    }

    doFocus(3); // Jusqu'à 3 tentatives
  };

  // ── 11. UPDATESTATUS ─────────────────────────────────────────────────────
  // Responsabilité UNIQUE : undo/redo status + strikethrough + trailing line.
  // NE regroupe PLUS les images (évite de casser le curseur à chaque frappe).
  function updateStatus() {
    var undo = document.queryCommandEnabled('undo');
    var redo = document.queryCommandEnabled('redo');
    window.ReactNativeWebView.postMessage(JSON.stringify({
      type: 'COMMAND_STATUS',
      undo: undo,
      redo: redo
    }));
    applyStrikethroughs();
    ensureTrailingLine();
  }

  // ── 12. LISTENERS ────────────────────────────────────────────────────────
  document.addEventListener('input', function() {
    updateStatus();
    // 20ms : suit la frappe sans bloquer ni spammer
    scheduleMeasure(20);
  });

  document.addEventListener('click', function() {
    updateStatus();
    scheduleMeasure(20);
  });

  document.addEventListener('keyup', updateStatus);

  document.addEventListener('selectionchange', function() {
    var undo = document.queryCommandEnabled('undo');
    var redo = document.queryCommandEnabled('redo');
    window.ReactNativeWebView.postMessage(JSON.stringify({
      type: 'COMMAND_STATUS',
      undo: undo,
      redo: redo
    }));
  });

  // ── 13. HANDLER KEYDOWN : sortie de liste checkbox ───────────────────────
  // Quand l'utilisateur appuie sur Enter dans une liste checkbox vide,
  // on sort de la liste proprement sans casser les images voisines.
  document.addEventListener('keydown', function(e) {
    if (e.key !== 'Enter') return;

    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;

    var anchor = sel.anchorNode;
    var node = anchor.nodeType === 3 ? anchor.parentNode : anchor;
    var li = node.closest ? node.closest('li') : null;

    if (!li) return;
    if (!li.parentNode) return;
    if (!li.parentNode.classList.contains('x-todo')) return;

    var text = li.textContent.trim();
    if (text !== '') return;

    // Item vide → sortir de la liste
    e.preventDefault();
    e.stopPropagation();

    var ol = li.parentNode;
    var parent = ol.parentNode;
    var nextElement = ol.nextSibling;

    if (ol.children.length <= 1) {
      ol.remove();
    } else {
      li.remove();
    }

    // Créer la ligne vide de sortie
    var div = document.createElement('p');
    div.innerHTML = '<br>';

    if (parent) {
      if (nextElement) {
        parent.insertBefore(div, nextElement);
      } else {
        parent.appendChild(div);
      }
    } else {
      var editorEl = document.querySelector('.pell-content');
      if (editorEl) editorEl.appendChild(div);
    }

    // Placer le curseur dans la nouvelle ligne
    var editorEl = document.querySelector('.pell-content');
    if (editorEl) {
      editorEl.focus();
      try {
        var range = document.createRange();
        range.setStart(div, 0);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      } catch(err) {}
    }

    updateStatus();
    scheduleMeasure(200);

    window.ReactNativeWebView.postMessage(JSON.stringify({
      type: 'CONTENT_CHANGE',
      data: (document.querySelector('.pell-content') || {}).innerHTML || ''
    }));
  }, true);

  // ── 14. POLLING DE SÉCURITÉ ──────────────────────────────────────────────
  // Toutes les 2s : filet de sécurité si ResizeObserver rate quelque chose
  setInterval(function() {
    updateStatus();
    scheduleMeasure(0);
  }, 2000);

  // Mesure initiale
  setTimeout(updateStatus, 500);

})();
`;

// ─────────────────────────────────────────────────────────────
// HTML d'un bloc image (réutilisé dans takePhoto & selectPhoto)
// onload délègue à window.scheduleMeasure (défini dans EDITOR_INIT_SCRIPT)
// → zéro manipulation d'overflow, zéro risque de perte de focus
// ─────────────────────────────────────────────────────────────
function buildImageHTML(dataUrl: string, label: string, id: string): string {
  const onload = `(function(img){
    if (typeof window.scheduleMeasure === 'function') {
      window.scheduleMeasure(50);
      setTimeout(function(){ window.scheduleMeasure(50); }, 300);
      setTimeout(function(){ window.scheduleMeasure(50); }, 800);
    }
  })(this)`;

  const optionsBtnOnclick = `window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'IMAGE_OPTIONS', id: '${id}', label: '${label}' }))`;

  return `
    <div class="note-image-block" id="${id}" contenteditable="false" style="margin:16px 0 !important;display:flex !important;flex-direction:column !important;align-items:center !important;clear:both !important;width:100% !important;position:relative !important;">
      <div class="image-wrapper" style="position:relative !important;display:flex !important;justify-content:center !important;width:100% !important;height:auto !important;min-height:auto !important;">
        <img
          src="${dataUrl}"
          onload="${onload.replace(/"/g, '&quot;').replace(/\n/g, ' ')}"
          style="width:100% !important;height:auto !important;max-height:none !important;max-width:100% !important;object-fit:contain !important;border-radius:16px !important;display:block !important;"
        />
        <button
          class="options-btn"
          onclick="${optionsBtnOnclick}"
          style="position:absolute;top:12px;right:12px;background-color:rgba(0,0,0,0.65);border:none;width:30px;height:30px;border-radius:15px;display:flex;align-items:center;justify-content:center;color:white;font-size:16px;font-weight:bold;cursor:pointer;outline:none;-webkit-tap-highlight-color:transparent;"
        >⋮</button>
      </div>
      <div class="image-label" style="background-color:transparent !important;margin-top:8px !important;text-align:left !important;width:100% !important;box-sizing:border-box !important;position:static !important;padding:0 !important;word-break:break-word !important;white-space:normal !important;">
        <span class="image-label-text" style="color:#FFFFFF !important;font-size:15px !important;font-weight:500 !important;font-family:-apple-system,sans-serif !important;line-height:1.3 !important;">${label}</span>
      </div>
    </div>
    <p><br></p>
  `;
}

// ─────────────────────────────────────────────────────────────
// Composant principal
// ─────────────────────────────────────────────────────────────
export default function NoteEditorScreen() {
  const router = useRouter();
  const richText = useRef<RichEditor>(null);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isKeyboardVisible, setKeyboardVisible] = useState(false);
  const [isSheetVisible, setIsSheetVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [editorHeight, setEditorHeight] = useState(200);

  const [activeStyles, setActiveStyles] = useState<string[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [isCameraSheetVisible, setIsCameraSheetVisible] = useState(false);
  const [audioMetadata, setAudioMetadata] = useState<{ duration: number } | null>(null);
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [isAudioSheetVisible, setIsAudioSheetVisible] = useState(false);
  const [transcriptionText, setTranscriptionText] = useState<string>('');
  const [clickedImageId, setClickedImageId] = useState<string | null>(null);
  const [isImageOptionsSheetVisible, setIsImageOptionsSheetVisible] = useState(false);
  const [isRenameDialogVisible, setIsRenameDialogVisible] = useState(false);
  const [renameValue, setRenameValue] = useState('');

  // ── États dynamiques pour le menu dropdown ─────────────────────────────
  const [isPinned, setIsPinned] = useState(false);
  const [bgIndex, setBgIndex] = useState(0);
  const bgColors = ['#000000', '#1C1C1E', '#160d26', '#0d1626']; // Noir, Gris, Violet, Bleu
  
  const [creationDate] = useState(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  });

  const handleShare = async () => {
    try {
      const plainText = content.replace(/<[^>]*>/g, '').trim();
      await Share.share({
        title: title || 'Note sans titre',
        message: `${title || 'Note sans titre'}\n\n${plainText || '(Pas de contenu)'}`,
      });
    } catch (error: any) {
      alert(`Erreur lors du partage : ${error.message}`);
    }
  };

  const handleDeleteNote = () => {
    setTitle('');
    setContent('');
    setAudioUri(null);
    setAudioMetadata(null);
    setTranscriptionText('');
    richText.current?.setContentHTML('');
    alert('Note supprimée avec succès.');
    router.back();
  };

  const handleReminder = () => {
    alert('Rappel programmé pour cette note !');
  };

  const handleMoveNote = () => {
    alert('Note déplacée vers les archives.');
  };

  // ── Génération du label horodaté ──────────────────────────────────────
  const generateImageLabel = () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  };

  // ── Écoute clavier ────────────────────────────────────────────────────
  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardVisible(false)
    );
    return () => { showSub.remove(); hideSub.remove(); };
  }, []);

  // ── Suppression d'une image inline ────────────────────────────────────
  const handleDeleteInlineImage = () => {
    if (!clickedImageId) return;
    const script = `
      (function() {
        var el = document.getElementById('${clickedImageId}');
        if (!el) return;
        // Si dans une grille, on regarde combien d'images restent
        var grid = el.closest('.note-image-grid');
        el.remove();
        if (grid) {
          if (typeof window.ungroupLoneImages === 'function') window.ungroupLoneImages();
        }
        if (typeof window.scheduleMeasure === 'function') window.scheduleMeasure(150);
        var editorEl = document.querySelector('.pell-content');
        if (editorEl) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'CONTENT_CHANGE', data: editorEl.innerHTML
          }));
        }
      })();
    `;
    richText.current?.injectJavascript(script);
    setIsImageOptionsSheetVisible(false);
    setClickedImageId(null);
  };

  // ── Remplacement / recadrage d'une image inline ───────────────────────
  const handleCropInlineImage = async () => {
    if (!clickedImageId) return;
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { alert("Permission d'accéder à la galerie refusée."); return; }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true, quality: 0.6, base64: true,
    });

    if (!result.canceled && result.assets?.length > 0) {
      const asset = result.assets[0];
      const dataUrl = `data:image/jpeg;base64,${asset.base64}`;
      const script = `
        (function() {
          var el = document.getElementById('${clickedImageId}');
          if (!el) return;
          var imgEl = el.querySelector('img');
          if (imgEl) {
            imgEl.src = '${dataUrl}';
            var editorEl = document.querySelector('.pell-content');
            if (editorEl) {
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'CONTENT_CHANGE', data: editorEl.innerHTML
              }));
            }
          }
        })();
      `;
      richText.current?.injectJavascript(script);
    }
    setIsImageOptionsSheetVisible(false);
    setClickedImageId(null);
  };

  // ── Renommage d'une image inline ──────────────────────────────────────
  const handleRenameInlineImage = (newLabel: string) => {
    if (!clickedImageId || !newLabel.trim()) return;
    const safeLabel = newLabel.replace(/'/g, "\\'");
    const script = `
      (function() {
        var el = document.getElementById('${clickedImageId}');
        if (!el) return;
        var labelEl = el.querySelector('.image-label-text');
        if (labelEl) {
          labelEl.textContent = '${safeLabel}';
          var btn = el.querySelector('.options-btn');
          if (btn) {
            btn.setAttribute('onclick',
              "window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'IMAGE_OPTIONS', id: '${clickedImageId}', label: '${safeLabel}' }))"
            );
          }
          var editorEl = document.querySelector('.pell-content');
          if (editorEl) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'CONTENT_CHANGE', data: editorEl.innerHTML
            }));
          }
        }
      })();
    `;
    richText.current?.injectJavascript(script);
    setIsRenameDialogVisible(false);
    setClickedImageId(null);
  };

  // ── Insertion d'image (caméra ou galerie) ─────────────────────────────
  const insertImage = async (fromCamera: boolean) => {
    let asset: ImagePicker.ImagePickerAsset | null = null;

    if (fromCamera) {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') { alert("Permission caméra refusée."); return; }
      const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, quality: 0.6, base64: true });
      if (!result.canceled && result.assets?.length > 0) asset = result.assets[0];
    } else {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') { alert("Permission galerie refusée."); return; }
      const result = await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, quality: 0.6, base64: true });
      if (!result.canceled && result.assets?.length > 0) asset = result.assets[0];
    }

    if (!asset) return;

    const dataUrl = `data:image/jpeg;base64,${asset.base64}`;
    const label = generateImageLabel();
    const id = 'img-block-' + Date.now();
    const html = buildImageHTML(dataUrl, label, id);

    // Insérer le HTML dans l'éditeur
    richText.current?.insertHTML(html);
    setIsCameraSheetVisible(false);

    // Après insertion : regrouper si nécessaire + placer le curseur après
    // Délai pour laisser le DOM se stabiliser avant de manipuler
    setTimeout(() => {
      richText.current?.injectJavascript(`
        (function() {
          if (typeof window.groupAdjacentImages === 'function') {
            window.groupAdjacentImages();
          }
          // Petit délai supplémentaire pour que le groupement soit terminé
          setTimeout(function() {
            if (typeof window.focusAfterElement === 'function') {
              window.focusAfterElement('${id}');
            }
          }, 100);
        })();
      `);
    }, 350);
  };

  // takePhoto et selectPhoto délèguent à insertImage
  const takePhoto = () => insertImage(true);
  const selectPhoto = () => insertImage(false);

  const isActive = (action: string) => activeStyles.includes(action);

  // ── Transcription audio ───────────────────────────────────────────────
  const getTranscription = async (uri: string) => {
    setIsLoading(true);
    try {
      const formData = new FormData();
      // @ts-ignore
      formData.append('file', { uri, type: 'audio/m4a', name: 'audio.m4a' });
      const { data, error: functionError } = await supabase.functions.invoke('whisper-stt', { body: formData });
      if (functionError) throw functionError;
      if (data.text) {
        setTranscriptionText(data.text);
        richText.current?.insertText(data.text);
      }
    } catch (err: any) {
      console.error('Transcription Error:', err);
      alert(`Erreur de transcription: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────────
  // RENDU
  // ─────────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: bgColors[bgIndex] }]}>
      <KeyboardAvoidingView
        style={styles.keyboardAvoiding}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >

        {/* ── Header ── */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.circleButton} onPress={() => router.back()}>
            <ArrowLeft size={24} color="#FFFFFF" strokeWidth={1.5} />
          </TouchableOpacity>

          <View style={styles.headerRight}>
            <View style={styles.undoRedoPill}>
              <TouchableOpacity
                style={styles.pillButton}
                onPress={() => richText.current?.sendAction(actions.undo, 'result')}
                disabled={!canUndo}
              >
                <Undo size={20} color={canUndo ? "#FFFFFF" : "#48484A"} strokeWidth={2} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.pillButton}
                onPress={() => richText.current?.sendAction(actions.redo, 'result')}
                disabled={!canRedo}
              >
                <Redo size={20} color={canRedo ? "#FFFFFF" : "#48484A"} strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <Dropdown>
              <Dropdown.Trigger style={styles.circleButton}>
                <MoreVertical size={24} color="#FFFFFF" strokeWidth={1.5} />
              </Dropdown.Trigger>
              <Dropdown.Content style={styles.dropdownContent} position="auto">
                {/* ── Boutons carrés du haut ── */}
                <View style={styles.menuTopRow}>
                  <TouchableOpacity
                    style={[styles.menuSquareBtn, isPinned && styles.menuSquareBtnActive]}
                    onPress={() => setIsPinned(p => !p)}
                  >
                    <Pin size={22} color={isPinned ? '#0A84FF' : '#FFFFFF'} strokeWidth={1.5} />
                    <Text style={[styles.menuSquareText, isPinned && { color: '#0A84FF' }]}>
                      {isPinned ? 'Épinglé' : 'Épingler'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.menuSquareBtn}
                    onPress={() => setBgIndex(i => (i + 1) % bgColors.length)}
                  >
                    <View style={[styles.bgColorDot, { backgroundColor: bgColors[(bgIndex + 1) % bgColors.length] }]} />
                    <Shirt size={22} color="#FFFFFF" strokeWidth={1.5} style={{ marginTop: -4 }} />
                    <Text style={styles.menuSquareText}>Fond</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.menuSquareBtn} onPress={handleShare}>
                    <Share2 size={22} color="#FFFFFF" strokeWidth={1.5} />
                    <Text style={styles.menuSquareText}>Partager</Text>
                  </TouchableOpacity>
                </View>

                {/* ── Liste d'actions ── */}
                <View style={styles.actionListContainer}>
                  <Dropdown.Item
                    style={[styles.actionItem, styles.actionItemBorder]}
                    onPress={handleReminder}
                  >
                    <AlarmClock size={20} color="#FFFFFF" strokeWidth={1.5} />
                    <Text style={styles.actionText}>Rappel</Text>
                  </Dropdown.Item>
                  <Dropdown.Item
                    style={[styles.actionItem, styles.actionItemBorder]}
                    onPress={handleMoveNote}
                  >
                    <FolderOutput size={20} color="#FFFFFF" strokeWidth={1.5} />
                    <Text style={styles.actionText}>Déplacer la note</Text>
                  </Dropdown.Item>
                  <Dropdown.Item
                    style={styles.actionItem}
                    onPress={handleDeleteNote}
                  >
                    <Trash2 size={20} color="#FF453A" strokeWidth={1.5} />
                    <Text style={[styles.actionText, { color: '#FF453A' }]}>Supprimer</Text>
                  </Dropdown.Item>
                </View>

                {/* ── Date de création dynamique ── */}
                <Text style={styles.footerDate}>Créé à : {creationDate}</Text>
              </Dropdown.Content>
            </Dropdown>
          </View>
        </View>

        {/* ── Corps de la note ── */}
        <ScrollView
          style={styles.scrollContainer}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <TextInput
            style={styles.titleInput}
            placeholder="Titre"
            placeholderTextColor="#48484A"
            value={title}
            onChangeText={setTitle}
            maxLength={100}
            autoFocus
          />

          {audioMetadata && (
            <TouchableOpacity
              style={styles.audioIndicatorContainer}
              onPress={() => setIsAudioSheetVisible(true)}
              activeOpacity={0.7}
            >
              <CustomWaveformIcon />
              <Text style={styles.audioIndicatorText}>
                {`${Math.floor(audioMetadata.duration / 60)}:${(audioMetadata.duration % 60).toString().padStart(2, '0')} · Audio avec transcription`}
              </Text>
            </TouchableOpacity>
          )}

          <RichEditor
            ref={richText}
            style={[styles.richEditor, { height: Math.max(200, editorHeight) }]}
            placeholder="Prendre des notes"
            initialContentHTML={content}
            scrollEnabled={false}
            useContainer={false}
            onChange={setContent}
            onMessage={(data) => {
              if (!data) return;

              if (data.type === 'COMMAND_STATUS') {
                setCanUndo(data.undo);
                setCanRedo(data.redo);

              } else if (data.type === 'IMAGE_OPTIONS') {
                setClickedImageId(data.id);
                setRenameValue(data.label);
                setIsImageOptionsSheetVisible(true);

              } else if (data.type === 'HEIGHT_UPDATE') {
                const h = data.height;
                if (typeof h === 'number' && h > 50) {
                  // Affectation directe : permet aussi bien la croissance que la réduction
                  // (ex: suppression d'une grande image → l'éditeur reprend sa taille normale)
                  setEditorHeight(h + 35);
                }

              } else if (data.type === 'CONTENT_CHANGE') {
                if (data.data) setContent(data.data);
              }
            }}
            editorInitializedCallback={() => {
              richText.current?.injectJavascript(EDITOR_INIT_SCRIPT);
              richText.current?.registerToolbar((items) => {
                setActiveStyles(items as string[]);
              });
            }}
            editorStyle={{
              backgroundColor: 'transparent',
              color: '#FFFFFF',
              placeholderColor: '#48484A',
              contentCSSText: `
                font-size: 16px;
                font-family: sans-serif;
                padding-left: 0px;
                padding-top: 0px;
                margin-top: 0px;

                input[type="checkbox"] {
                  width: 18px;
                  height: 18px;
                  margin-right: 8px;
                  vertical-align: middle;
                  accent-color: #0A84FF;
                }
                .x-todo-box {
                  margin-right: 14px !important;
                }
                li {
                  margin-bottom: 12px !important;
                }
                .options-btn {
                  position: absolute;
                  top: 12px;
                  right: 12px;
                  background-color: rgba(0, 0, 0, 0.65);
                  border: none;
                  width: 30px;
                  height: 30px;
                  border-radius: 15px;
                  display: flex;
                  align-items: center;
                  justify-content: center;
                  color: white;
                  font-size: 16px;
                  font-weight: bold;
                  cursor: pointer;
                  outline: none;
                  -webkit-tap-highlight-color: transparent;
                }
              `,
            }}
          />
        </ScrollView>

        {/* ── Barre d'outils flottante ── */}
        <View style={styles.bottomToolbarContainer}>
          <View style={styles.bottomToolbar}>
            <TouchableOpacity style={styles.toolbarButton} onPress={() => setIsCameraSheetVisible(true)}>
              <Camera size={22} color="#D1D1D6" strokeWidth={1.5} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.toolbarButton} onPress={() => setIsSheetVisible(true)}>
              {isLoading
                ? <ActivityIndicator size="small" color="#0A84FF" />
                : <Mic size={22} color="#D1D1D6" strokeWidth={1.5} />
              }
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.toolbarButton}
              onPress={() => richText.current?.sendAction(actions.checkboxList, 'result')}
            >
              <CheckCircle2 size={22} color="#D1D1D6" strokeWidth={1.5} />
            </TouchableOpacity>
          </View>
        </View>

      </KeyboardAvoidingView>

      {/* ── Modaux & sheets ── */}

      <RecordingBottomSheet
        isVisible={isSheetVisible}
        onClose={() => setIsSheetVisible(false)}
        onRecordingComplete={(uri, duration) => {
          setIsSheetVisible(false);
          setAudioUri(uri);
          if (duration !== undefined) setAudioMetadata({ duration });
          getTranscription(uri);
        }}
      />

      <Modal
        visible={isCameraSheetVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsCameraSheetVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setIsCameraSheetVisible(false)}
        >
          <Animated.View entering={SlideInDown.duration(200)} exiting={SlideOutDown.duration(200)} style={styles.cameraSheetContainer}>
            <View style={styles.cameraSheetContent}>
              <TouchableOpacity style={styles.cameraSheetButton} onPress={takePhoto}>
                <Camera size={26} color="#FFFFFF" strokeWidth={1.5} />
                <Text style={styles.cameraSheetButtonText}>Prendre une photo</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.cameraSheetButton} onPress={selectPhoto}>
                <ImageIcon size={26} color="#FFFFFF" strokeWidth={1.5} />
                <Text style={styles.cameraSheetButtonText} numberOfLines={1}>Sélectionner une photo</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </TouchableOpacity>
      </Modal>

      {audioUri && (
        <AudioTranscriptionBottomSheet
          isVisible={isAudioSheetVisible}
          onClose={() => setIsAudioSheetVisible(false)}
          audioUrl={audioUri}
          transcription={transcriptionText || "Aucune transcription disponible"}
          onDelete={() => {
            setAudioUri(null);
            setAudioMetadata(null);
            setTranscriptionText('');
          }}
        />
      )}

      {/* Options image */}
      <Modal
        visible={isImageOptionsSheetVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsImageOptionsSheetVisible(false)}
      >
        <TouchableOpacity style={styles.sheetOverlay} activeOpacity={1} onPress={() => setIsImageOptionsSheetVisible(false)}>
          <View style={styles.sheetContent}>
            <View style={styles.sheetIndicator} />
            <Text style={styles.sheetTitle}>Options de l'image</Text>
            <View style={styles.sheetMenu}>
              <TouchableOpacity style={styles.sheetMenuItem} onPress={() => { setIsImageOptionsSheetVisible(false); setIsRenameDialogVisible(true); }}>
                <Ionicons name="pencil-outline" size={20} color="#FFFFFF" />
                <Text style={styles.sheetMenuText}>Renommer</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.sheetMenuItem} onPress={handleCropInlineImage}>
                <Ionicons name="crop-outline" size={20} color="#FFFFFF" />
                <Text style={styles.sheetMenuText}>Rogner ou Remplacer</Text>
              </TouchableOpacity>
              <View style={styles.sheetMenuSeparator} />
              <TouchableOpacity style={styles.sheetMenuItem} onPress={handleDeleteInlineImage}>
                <Ionicons name="trash-outline" size={20} color="#FF453A" />
                <Text style={[styles.sheetMenuText, { color: '#FF453A' }]}>Supprimer</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Dialogue renommage */}
      <Modal
        visible={isRenameDialogVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsRenameDialogVisible(false)}
      >
        <View style={styles.dialogOverlay}>
          <View style={styles.dialogContent}>
            <Text style={styles.dialogTitle}>Renommer l'image</Text>
            <TextInput
              style={styles.dialogInput}
              value={renameValue}
              onChangeText={setRenameValue}
              placeholder="Nom de l'image"
              placeholderTextColor="#48484A"
              autoFocus
              selectTextOnFocus
            />
            <View style={styles.dialogButtons}>
              <TouchableOpacity style={[styles.dialogButton, styles.dialogButtonCancel]} onPress={() => setIsRenameDialogVisible(false)}>
                <Text style={styles.dialogButtonCancelText}>Annuler</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.dialogButton, styles.dialogButtonSave]}
                onPress={() => { if (renameValue.trim()) handleRenameInlineImage(renameValue.trim()); }}
              >
                <Text style={styles.dialogButtonSaveText}>Enregistrer</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

// ─────────────────────────────────────────────────────────────
// STYLES (identiques à l'original)
// ─────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#000000' },
  keyboardAvoiding: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  circleButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1C1C1E', justifyContent: 'center', alignItems: 'center' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  undoRedoPill: { flexDirection: 'row', backgroundColor: '#1C1C1E', borderRadius: 22, paddingHorizontal: 8, height: 44, alignItems: 'center', gap: 4 },
  pillButton: { padding: 8 },
  scrollContainer: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 0, paddingBottom: 100 },
  titleInput: { fontSize: 32, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 0, paddingHorizontal: 0 },
  richEditor: { minHeight: 200 },
  bottomToolbarContainer: { position: 'absolute', bottom: 12, left: 0, right: 0, alignItems: 'center' },
  bottomToolbar: { flexDirection: 'row', backgroundColor: '#1C1C1E', borderRadius: 24, paddingHorizontal: 16, paddingVertical: 10, gap: 16, borderWidth: 1, borderColor: '#333336', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 8 },
  toolbarButton: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },
  dropdownContent: { backgroundColor: '#1C1C1E', borderRadius: 24, padding: 16, width: 320, borderWidth: 1, borderColor: '#333336' },
  menuTopRow: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginBottom: 16 },
  menuSquareBtn: { width: 75, height: 75, borderRadius: 12, borderWidth: 1, borderColor: '#48484A', justifyContent: 'center', alignItems: 'center', padding: 4 },
  menuSquareBtnActive: { borderColor: '#0A84FF', backgroundColor: '#0A84FF15' },
  bgColorDot: { width: 10, height: 10, borderRadius: 5, position: 'absolute', top: 8, right: 8 },
  menuSquareText: { color: '#FFFFFF', fontSize: 10, textAlign: 'center', marginTop: 6, lineHeight: 12 },
  actionListContainer: { borderWidth: 1, borderColor: '#48484A', borderRadius: 16, overflow: 'hidden' },
  actionItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', paddingVertical: 14, paddingHorizontal: 16 },
  actionItemBorder: { borderBottomWidth: 1, borderBottomColor: '#333336' },
  actionText: { color: '#FFFFFF', fontSize: 15, marginLeft: 12 },
  footerDate: { color: '#8E8E93', fontSize: 12, marginTop: 16, marginLeft: 4 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  cameraSheetContainer: { paddingHorizontal: 16, paddingBottom: 40 },
  cameraSheetContent: { gap: 12 },
  cameraSheetButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1C1C1E', paddingVertical: 16, paddingHorizontal: 20, borderRadius: 16, borderWidth: 1, borderColor: '#333336' },
  cameraSheetButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '500', marginLeft: 12 },
  audioIndicatorContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, marginTop: 4 },
  audioIndicatorText: { color: '#FFFFFF', fontSize: 14, fontWeight: '500' },
  customWaveform: { flexDirection: 'row', alignItems: 'center', gap: 3, marginRight: 8 },
  waveBar: { width: 2.5, backgroundColor: '#FFFFFF', borderRadius: 1.25 },
  imageGalleryContainer: { width: '100%', marginVertical: 16 },
  singleImageWrapper: { width: '100%', position: 'relative' },
  singleImage: { width: '100%', borderRadius: 16 },
  imageLabelBar: { backgroundColor: '#1C1C1E', borderRadius: 8, paddingVertical: 10, marginTop: 8, width: '100%', alignItems: 'center', justifyContent: 'center' },
  imageLabel: { fontSize: 14, color: '#FFFFFF', fontWeight: '500' },
  imageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, width: '100%' },
  gridImageWrapper: { position: 'relative', marginBottom: 12 },
  gridImage: { borderRadius: 16 },
  imageGridLabel: { fontSize: 14, color: '#FFFFFF', marginTop: 6, fontWeight: '500', textAlign: 'center' },
  optionsButton: { position: 'absolute', top: 8, right: 8, backgroundColor: 'rgba(0,0,0,0.6)', width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center', zIndex: 10 },
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheetContent: { backgroundColor: '#1C1C1E', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingBottom: 40, paddingTop: 10, alignItems: 'center' },
  sheetIndicator: { width: 40, height: 5, borderRadius: 2.5, backgroundColor: '#3A3A3C', marginBottom: 20 },
  sheetTitle: { fontSize: 18, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 20 },
  sheetMenu: { width: '100%', backgroundColor: '#2C2C2E', borderRadius: 14, overflow: 'hidden' },
  sheetMenuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, paddingHorizontal: 20, gap: 12 },
  sheetMenuText: { color: '#FFFFFF', fontSize: 16, fontWeight: '500' },
  sheetMenuSeparator: { height: 1, backgroundColor: '#3A3A3C' },
  dialogOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  dialogContent: { backgroundColor: '#2C2C2E', borderRadius: 16, width: '100%', maxWidth: 320, padding: 20, alignItems: 'center', borderWidth: 1, borderColor: '#3A3A3C', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 6, elevation: 8 },
  dialogTitle: { fontSize: 18, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 16 },
  dialogInput: { width: '100%', backgroundColor: '#1C1C1E', borderRadius: 8, color: '#FFFFFF', fontSize: 16, paddingVertical: 10, paddingHorizontal: 12, marginBottom: 20, borderWidth: 1, borderColor: '#3A3A3C' },
  dialogButtons: { flexDirection: 'row', gap: 12, width: '100%' },
  dialogButton: { flex: 1, paddingVertical: 12, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  dialogButtonCancel: { backgroundColor: '#3A3A3C' },
  dialogButtonCancelText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  dialogButtonSave: { backgroundColor: '#0A84FF' },
  dialogButtonSaveText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
