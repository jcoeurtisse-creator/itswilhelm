import { AudioTranscriptionBottomSheet } from '@/components/AudioTranscriptionBottomSheet';
import Dropdown from '@/components/Dropdown';
import { RecordingBottomSheet } from '@/components/RecordingBottomSheet';
import { AGATHA_FONT_BASE64 } from '@/features/Agatha_sansa_font/agatha_font_base64';
import { CAVEAT_FONT_BASE64 } from '@/features/Caveat_font/caveat_font_base64';
import { POSCA_FONT_BASE64 } from '@/features/Posca Mad Thrasherz_font/posca_font_base64';
import { YUKI_FONT_BASE64 } from '@/features/YukiHandwritingEng-Regular_font/yuki_font_base64';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import {
  AlarmClock,
  ArrowLeft,
  Camera,
  CheckCircle2,
  FolderOutput,
  Image as ImageIcon,
  Mic,
  MoreVertical,
  Redo2,
  Share2,
  Shirt,
  Trash2,
  Type,
  Undo2,
  Lock,
  Unlock,
  Sparkles,
  FolderPlus,
  Globe,
  ListTodo
} from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { RichEditor, actions } from 'react-native-pell-rich-editor';
import Animated, { SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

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

  // ── 0. INJECTION POLICE CUSTOM ──────────────────────────────────────────
  // @font-face DOIT être dans une balise <style> du <head>, pas en inline CSS.
  (function() {
    var style = document.createElement('style');
    style.textContent = "@font-face { font-family: 'Posca Mad Thrasherz'; src: url('data:font/ttf;base64," + window._POSCA_FONT_B64 + "') format('truetype'); font-weight: normal; font-style: normal; }\\n" +
                        "@font-face { font-family: 'Caveat'; src: url('data:font/ttf;base64," + window._CAVEAT_FONT_B64 + "') format('truetype'); font-weight: normal; font-style: normal; }\\n" +
                        "@font-face { font-family: 'Agatha Sansa'; src: url('data:font/otf;base64," + window._AGATHA_FONT_B64 + "') format('opentype'); font-weight: normal; font-style: normal; }\\n" +
                        "@font-face { font-family: 'YukiHandwritingEng-Regular'; src: url('data:font/ttf;base64," + window._YUKI_FONT_B64 + "') format('truetype'); font-weight: normal; font-style: normal; }\\n" +
                        "font[face='Posca Mad Thrasherz'], [style*='Posca Mad Thrasherz'] { font-family: 'Posca Mad Thrasherz', sans-serif !important; }\\n" +
                        "font[face='Caveat'], [style*='Caveat'] { font-family: 'Caveat', cursive !important; }\\n" +
                        "font[face='Agatha Sansa'], [style*='Agatha Sansa'] { font-family: 'Agatha Sansa', cursive !important; }\\n" +
                        "font[face='YukiHandwritingEng-Regular'], [style*='YukiHandwritingEng-Regular'] { font-family: 'YukiHandwritingEng-Regular', cursive !important; }";
    document.head.appendChild(style);
  })();

  // ── 1. L'éditeur gère son scroll en interne ──────────────────────────
  document.documentElement.style.height = '100%';
  document.body.style.height = '100%';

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

    // 1. Déplacer les blocs image hors de leurs wrappers <p> ou <div>
    //    Le wrapper peut contenir l'image + des <p><br> vides mais PAS de vrai texte.
    //    IMPORTANT : on ne vérifie PAS textContent (le label de l'image a du texte).
    //    On vérifie que tous les enfants du wrapper sont soit des .note-image-block,
    //    soit des éléments vides (p/div/br sans texte propre).
    var blocks = Array.from(editor.querySelectorAll('.note-image-block'));
    blocks.forEach(function(block) {
      var parent = block.parentElement;
      if (!parent) return;
      if (parent === editor) return;
      if (parent.classList.contains('note-image-grid')) return;

      var kids = Array.from(parent.children);
      var hasImageBlock = kids.some(function(c) {
        return c.classList && c.classList.contains('note-image-block');
      });
      var allOkay = kids.every(function(c) {
        if (c.classList && c.classList.contains('note-image-block')) return true;
        // Élément vide (p/div/span/br sans texte propre)
        return c.textContent.trim() === '';
      });

      if (hasImageBlock && allOkay) {
        // Extraire tous les blocs image du wrapper vers le parent du wrapper
        Array.from(parent.querySelectorAll(':scope > .note-image-block')).forEach(function(b) {
          parent.parentNode.insertBefore(b, parent);
        });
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
              labelSpan.style.cssText = 'color:#FFFFFF !important;font-size:14px !important;font-weight:500 !important;font-family:-apple-system,sans-serif !important;line-height:1.3 !important;';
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

  // ── 11. SAUVEGARDE DE SÉLECTION ──────────────────────────────────────────
  // Le WebView perd toute sélection quand on tape un bouton React Native.
  // On sauvegarde le dernier range non-effondré pour pouvoir le restaurer.
  window._savedRange = null;

  function isFontActiveForRange(range, fontName) {
    if (!range) return false;
    var node = range.startContainer;
    var element = node.nodeType === 1 ? node : node.parentElement;
    var targetName = fontName.replace(/\\s+/g, '').toLowerCase();
    while (element && element.classList && !element.classList.contains('pell-content')) {
      if (element.tagName === 'FONT') {
        var face = element.getAttribute('face');
        if (face && face.replace(/\\s+/g, '').toLowerCase() === targetName) return true;
      }
      var st = window.getComputedStyle(element);
      if (st.fontFamily) {
        var family = st.fontFamily.replace(/['"\\s]/g, '').toLowerCase();
        if (family.includes(targetName)) return true;
      }
      element = element.parentElement;
    }
    return false;
  }

  function isFontActive(fontName) {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return false;
    return isFontActiveForRange(sel.getRangeAt(0), fontName);
  }
  window.isFontActive = isFontActive;

  // Fonction exposée à React Native : manipulation DOM directe du range sauvegardé.
  // Supporte plusieurs polices. Si la police est déjà active, elle est retirée (toggle).
  window.applyFontToSavedRange = function(fontName) {
    if (!window._savedRange) return;
    var editorEl = document.querySelector('.pell-content');
    if (!editorEl) return;

    // Si la sélection sauvegardée est effondrée (collapsed), on ne peut pas appliquer
    if (window._savedRange.collapsed) return;

    try {
      // 1. Insérer des marqueurs temporaires pour figer la sélection physique dans le DOM
      var startMarker = document.createElement('span');
      startMarker.id = 'font-sel-start';
      var endMarker = document.createElement('span');
      endMarker.id = 'font-sel-end';

      var range = window._savedRange.cloneRange();
      
      // Insérer fin en premier pour ne pas décaler le début
      var endRange = range.cloneRange();
      endRange.collapse(false);
      endRange.insertNode(endMarker);

      var startRange = range.cloneRange();
      startRange.collapse(true);
      startRange.insertNode(startMarker);

      // 2. Déterminer si la police est déjà active pour cette sélection
      // Pour cela, on recrée un range temporaire entre nos marqueurs
      var checkRange = document.createRange();
      checkRange.setStartAfter(startMarker);
      checkRange.setEndBefore(endMarker);
      var isCurrentlyActive = isFontActiveForRange(checkRange, fontName);

      // 3. Retirer toutes les polices custom situées entre/autour de nos marqueurs
      var fontElements = Array.from(editorEl.querySelectorAll('span, font')).filter(function(f) {
        var family = (f.style.fontFamily || f.getAttribute('face') || '').replace(/['"\\s]/g,'').toLowerCase();
        return (family.includes('poscamadthrasherz') || family.includes('caveat') || family.includes('agathasansa') || family.includes('yukihandwriting')) && checkRange.intersectsNode(f);
      });

      fontElements.forEach(function(fontNode) {
        var parent = fontNode.parentNode;
        if (!parent) return;
        while (fontNode.firstChild) {
          parent.insertBefore(fontNode.firstChild, fontNode);
        }
        parent.removeChild(fontNode);
      });

      // 4. Restaurer la sélection à partir des marqueurs
      var startNode = document.getElementById('font-sel-start');
      var endNode = document.getElementById('font-sel-end');
      if (startNode && endNode) {
        var restoredRange = document.createRange();
        restoredRange.setStartAfter(startNode);
        restoredRange.setEndBefore(endNode);

        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(restoredRange);
        
        window._savedRange = restoredRange.cloneRange();
      }

      // Supprimer les marqueurs du DOM
      if (startNode) startNode.remove();
      if (endNode) endNode.remove();

      // 5. Appliquer la nouvelle police seulement si ce n'était pas déjà celle-ci
      if (!isCurrentlyActive && fontName) {
        editorEl.focus();
        
        var finalRange = window._savedRange.cloneRange();
        var sel2 = window.getSelection();
        sel2.removeAllRanges();
        sel2.addRange(finalRange);

        // Forcer le style inline avec styleWithCSS
        document.execCommand('styleWithCSS', false, true);
        document.execCommand('fontName', false, fontName);
      }

      // Synchroniser le contenu et mesurer
      if (typeof window.scheduleMeasure === 'function') window.scheduleMeasure(20);
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'CONTENT_CHANGE', data: editorEl.innerHTML
      }));
      if (typeof window.updateStatus === 'function') window.updateStatus();

    } catch(err) {
      // Nettoyage de sécurité des marqueurs si erreur
      var s = document.getElementById('font-sel-start');
      var e = document.getElementById('font-sel-end');
      if (s) s.remove();
      if (e) e.remove();
    }
  };

  function updateStatus() {
    var undo = document.queryCommandEnabled('undo');
    var redo = document.queryCommandEnabled('redo');
    var isPosca = isFontActive('Posca Mad Thrasherz');
    var isCaveat = isFontActive('Caveat');
    var isAgatha = isFontActive('Agatha Sansa');
    var isYuki = isFontActive('YukiHandwritingEng-Regular');
    // Mettre à jour l'état sauvegardé
    var sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      try { window._savedRange = sel.getRangeAt(0).cloneRange(); } catch(e) {}
    }
    window.ReactNativeWebView.postMessage(JSON.stringify({
      type: 'COMMAND_STATUS',
      undo: undo,
      redo: redo,
      isPosca: isPosca,
      isCaveat: isCaveat,
      isAgatha: isAgatha,
      isYuki: isYuki
    }));
    applyStrikethroughs();
    ensureTrailingLine();
  }
  window.updateStatus = updateStatus;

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

  // Sauvegarde dédiée du range — indépendante de updateStatus
  // pour ne jamais manquer la sélection sur Android (double-tap)
  function trySaveRange() {
    var sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      try { window._savedRange = sel.getRangeAt(0).cloneRange(); } catch(e) {}
    }
  }

  document.addEventListener('selectionchange', function() {
    trySaveRange();
    updateStatus();
  });

  // touchend : sur Android le selectionchange après double-tap peut être tardif
  // on capture aussi sur touchend pour être sûr
  document.addEventListener('touchend', function() {
    // Petit délai : laisser Android finaliser la sélection native
    setTimeout(trySaveRange, 50);
    setTimeout(trySaveRange, 150);
  }, { passive: true });

  // ── CRITIQUE : mousedown/touchstart sur les boutons hors WebView ─────────
  // Le tap React Native efface le focus WebView AVANT que touchend se déclenche.
  // On sauvegarde donc aussi au touchstart (le tout dernier moment possible).
  document.addEventListener('touchstart', function() {
    trySaveRange();
  }, { passive: true });

  document.addEventListener('mousedown', function() {
    trySaveRange();
  }, { passive: true });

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

  // ── 15. FREEZE SELECTION ─────────────────────────────────────────────────
  // Appelée par React Native AVANT d'ouvrir le sheet de polices.
  // Capture la sélection courante avant que le tap efface le focus WebView.
  window.freezeSelection = function() {
    var sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      try {
        var range = sel.getRangeAt(0);
        window._savedRange = range.cloneRange();
      } catch(e) {}
    }
    return window._savedRange !== null && !window._savedRange.collapsed;
  };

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
      <div class="image-label" style="background-color:transparent !important;margin-top:6px !important;text-align:left !important;width:100% !important;box-sizing:border-box !important;position:static !important;padding:0 !important;word-break:break-word !important;white-space:normal !important;">
        <span class="image-label-text" style="color:#8E8E93 !important;font-size:11px !important;font-weight:400 !important;font-family:-apple-system,sans-serif !important;line-height:1.3 !important;">${label}</span>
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
  const extractResolverRef = useRef<((images: { id: string; dataUrl: string; label: string }[]) => void) | null>(null);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isKeyboardVisible, setKeyboardVisible] = useState(false);
  const [isSheetVisible, setIsSheetVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [editorHeight, setEditorHeight] = useState(200);
  const [isPrivate, setIsPrivate] = useState(true);
  const [isEnriched, setIsEnriched] = useState(false);

  const [activeStyles, setActiveStyles] = useState<string[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [isPoscaActive, setIsPoscaActive] = useState(false);
  const [isCaveatActive, setIsCaveatActive] = useState(false);
  const [isAgathaActive, setIsAgathaActive] = useState(false);
  const [isYukiActive, setIsYukiActive] = useState(false);
  const [isFontSheetVisible, setIsFontSheetVisible] = useState(false);
  const [isVoiceMenuVisible, setIsVoiceMenuVisible] = useState(false);
  const [audioMetadata, setAudioMetadata] = useState<{ duration: number } | null>(null);
  const [audioUri, setAudioUri] = useState<string | null>(null);
  const [isAudioSheetVisible, setIsAudioSheetVisible] = useState(false);
  const [transcriptionText, setTranscriptionText] = useState<string>('');
  const [isEnriching, setIsEnriching] = useState(false);
  const [clickedImageId, setClickedImageId] = useState<string | null>(null);
  const [isImageOptionsSheetVisible, setIsImageOptionsSheetVisible] = useState(false);
  const [isRenameDialogVisible, setIsRenameDialogVisible] = useState(false);
  const [renameValue, setRenameValue] = useState('');

  // ── États dynamiques pour le menu dropdown ─────────────────────────────
  const [bgIndex, setBgIndex] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const bgColors = ['#000000', '#1C1C1E', '#160d26', '#0d1626']; // Noir, Gris, Violet, Bleu
  
  const [creationDate] = useState(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  });

  const handleSaveNote = async () => {
    if (!title.trim() && (!content || content === '<p><br></p>' || content.trim().length === 0)) return;
    if (isSaving || isSaved) return;
    
    setIsSaving(true);
    Keyboard.dismiss();
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase.from('transcriptions').insert({
        user_id: user?.id || null,
        title: title.trim() || 'Note sans titre',
        content: content,
        audio_url: audioUri || null,
        created_at: new Date().toISOString(),
      });
      if (error) throw error;
      setIsSaved(true);
      router.back();
    } catch (err: any) {
      console.error('Save error full:', JSON.stringify(err));
      alert(`Erreur sauvegarde\nCode: ${err?.code}\nMsg: ${err?.message}\nDetails: ${err?.details}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleShare = async () => {
    try {
      let shareTitle = title;
      let shareMessage = '';
      if (isEnriched) {
        const hMatch = content.match(/<h[12][^>]*>(.*?)<\/h[12]>/);
        if (hMatch) {
          shareTitle = hMatch[1].replace(/<[^>]*>/g, '').trim();
        }
        const plainText = content.replace(/<[^>]*>/g, '').trim();
        shareMessage = plainText;
      } else {
        const plainText = content.replace(/<[^>]*>/g, '').trim();
        shareMessage = `${title || 'Note sans titre'}\n\n${plainText || '(Pas de contenu)'}`;
      }

      await Share.share({
        title: shareTitle || 'Note sans titre',
        message: shareMessage,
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
    return `${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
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

  // ── Détection de note enrichie ────────────────────────────────────────
  useEffect(() => {
    if (content && (content.includes('<h1') || content.includes('<h2') || content.includes('class="audio-indicator"'))) {
      setIsEnriched(true);
    }
  }, [content]);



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

  // ── Remplacement d'une image inline ───────────────────────
  const handleReplaceInlineImage = async () => {
    if (!clickedImageId) return;
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { alert("Permission d'accéder à la galerie refusée."); return; }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: false, quality: 0.8, base64: true,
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

  // ── Rogner une image inline (Nécessite de la re-sélectionner pour le moment) ──
  const handleCropInlineImage = async () => {
    if (!clickedImageId) return;
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { alert("Permission d'accéder à la galerie refusée."); return; }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true, quality: 0.8, base64: true,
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

    // On passe le label et l'id via JSON.stringify() -> injecté comme de
    // vrais littéraux JS sûrs (gère guillemets, backslashes, apostrophes,
    // accents...) au lieu de les concaténer manuellement dans le script.
    const safeId = JSON.stringify(clickedImageId);
    const safeLabel = JSON.stringify(newLabel.trim());

    const script = `
      (function() {
        var id = ${safeId};
        var label = ${safeLabel};
        var el = document.getElementById(id);
        if (!el) return;
        var labelEl = el.querySelector('.image-label-text');
        if (labelEl) {
          labelEl.textContent = label;
          var btn = el.querySelector('.options-btn');
          if (btn) {
            btn.setAttribute('onclick',
              'window.ReactNativeWebView.postMessage(JSON.stringify({ type: "IMAGE_OPTIONS", id: ' + JSON.stringify(id) + ', label: ' + JSON.stringify(label) + ' }))'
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
    let assets: ImagePicker.ImagePickerAsset[] = [];

    if (fromCamera) {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') { alert("Permission caméra refusée."); return; }
      const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, quality: 0.6, base64: true });
      if (!result.canceled && result.assets?.length > 0) assets = result.assets;
    } else {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') { alert("Permission galerie refusée."); return; }
      const result = await ImagePicker.launchImageLibraryAsync({ allowsEditing: false, allowsMultipleSelection: true, quality: 0.6, base64: true });
      if (!result.canceled && result.assets?.length > 0) assets = result.assets;
    }

    if (assets.length === 0) return;

    let htmlToInsert = '';
    let lastId = '';

    assets.forEach((asset, index) => {
      const dataUrl = `data:image/jpeg;base64,${asset.base64}`;
      const label = generateImageLabel();
      const id = 'img-block-' + Date.now() + '-' + index;
      lastId = id;
      htmlToInsert += buildImageHTML(dataUrl, label, id);
    });

    // Insérer le HTML dans l'éditeur
    richText.current?.insertHTML(htmlToInsert);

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
              window.focusAfterElement('${lastId}');
            }
          }, 100);
        })();
      `);
    }, 350);
  };

  // takePhoto et selectPhoto délèguent à insertImage
  const takePhoto = () => insertImage(true);
  const selectPhoto = () => insertImage(false);

  // ── Sélection d'un fichier audio existant ──────────────────────────────
  const selectAudioFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        copyToCacheDirectory: true,
      });

      if (result.canceled) return;

      const asset = result.assets[0];
      setIsVoiceMenuVisible(false);
      setAudioUri(asset.uri);

      // Obtenir la durée réelle de l'audio via expo-av
      let durationSec = 60; // Fallback par défaut
      try {
        const { sound, status } = await Audio.Sound.createAsync({ uri: asset.uri });
        if (status.isLoaded && status.durationMillis) {
          durationSec = Math.round(status.durationMillis / 1000);
        }
        await sound.unloadAsync();
      } catch (e) {
        console.warn("Erreur lecture durée:", e);
      }

      setAudioMetadata({ duration: durationSec });
      getTranscription(asset.uri);
    } catch (err) {
      console.error("Document Picker Error:", err);
      alert("Impossible de sélectionner ce fichier audio.");
    }
  };

  const isActive = (action: string) => activeStyles.includes(action);

  const handleApplyFont = () => {
    // window._savedRange est déjà capturé en continu (selectionchange, touchstart, touchend).
    // On appelle directement applyFontToSavedRange — inutile de freezeSelection ici :
    // au moment du tap RN le WebView a déjà perdu le focus, la sélection est déjà vide.
    richText.current?.injectJavascript(`
      if (typeof window.applyFontToSavedRange === 'function') {
        window.applyFontToSavedRange('Posca Mad Thrasherz');
      }
    `);
  };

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

  // ── Extraction des blocs image déjà présents dans le contenu ───────────
  // On délègue au DOM du WebView lui-même plutôt que de parser le HTML par
  // regex côté React Native : le WebView connaît sa propre structure exacte
  // (ordre des attributs, guillemets, espaces...) et ne peut pas se tromper.
  // Un timeout de sécurité évite de bloquer indéfiniment si le message
  // retour se perd (WebView pas encore prêt, etc.).
  const extractImagesFromContent = (): Promise<{ id: string; dataUrl: string; label: string }[]> => {
    return new Promise((resolve) => {
      const script = `
        (function() {
          var blocks = Array.from(document.querySelectorAll('.note-image-block'));
          var result = blocks.map(function(b) {
            var img = b.querySelector('img');
            var labelEl = b.querySelector('.image-label-text');
            return {
              id: b.id,
              dataUrl: img ? img.src : '',
              label: labelEl ? labelEl.textContent : ''
            };
          });
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'EXTRACTED_IMAGES',
            data: result
          }));
        })();
      `;

      extractResolverRef.current = resolve;
      richText.current?.injectJavascript(script);

      // Garde-fou : si le WebView ne répond pas sous 2s, on résout avec un
      // tableau vide plutôt que de bloquer enrichNote indéfiniment.
      setTimeout(() => {
        if (extractResolverRef.current === resolve) {
          extractResolverRef.current = null;
          resolve([]);
        }
      }, 2000);
    });
  };

  // ── "Améliorer ma note" — génération du rapport structuré par IA ───────
  // Envoie transcription + texte libre + photos (déjà en base64, déjà
  // labellisées) à l'edge function `enrich-note`. Celle-ci renvoie un JSON
  // { title, sections: [{ heading, text, photoIds: [] }] } où chaque photo
  // a été classée par thème et commentée par le modèle (vision).
  // On reconstruit ensuite le HTML avec le buildImageHTML existant pour ne
  // rien casser du système de grouping / options déjà en place.
  const enrichNote = async () => {
    const images = await extractImagesFromContent();
    if (!transcriptionText && images.length === 0) {
      alert("Ajoute au moins une note vocale ou une photo avant d'améliorer la note.");
      return;
    }

    setIsEnriching(true);
    try {
      const plainText = content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

      const { data, error: functionError } = await supabase.functions.invoke('enrich-note', {
        body: {
          title,
          transcription: transcriptionText,
          freeText: plainText,
          images: images.map((img) => ({ id: img.id, label: img.label, dataUrl: img.dataUrl })),
        },
      });

      if (functionError) throw functionError;
      if (!data?.sections || !Array.isArray(data.sections)) {
        throw new Error("Réponse inattendue de l'IA (pas de sections).");
      }

      // Reconstruction du HTML final à partir des sections retournées
      const imageById = new Map(images.map((img) => [img.id, img]));
      let newHtml = '';

      // Prepend audio indicator in HTML if audio metadata is present
      if (audioMetadata) {
        const formattedDuration = `${Math.floor(audioMetadata.duration / 60)}:${(audioMetadata.duration % 60).toString().padStart(2, '0')}`;
        newHtml += `
          <div class="audio-indicator" onclick="window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'OPEN_AUDIO_SHEET' }))" contenteditable="false" style="display:flex;align-items:center;margin-bottom:12px;color:#AEAEB2;font-size:13px;cursor:pointer;-webkit-tap-highlight-color:transparent;user-select:none;">
            <span style="margin-right:8px;display:inline-flex;align-items:center;gap:3px;">
              <span style="width:2.5px;height:4px;background-color:#AEAEB2;border-radius:1.25px;display:inline-block;"></span>
              <span style="width:2.5px;height:10px;background-color:#AEAEB2;border-radius:1.25px;display:inline-block;"></span>
              <span style="width:2.5px;height:16px;background-color:#AEAEB2;border-radius:1.25px;display:inline-block;"></span>
              <span style="width:2.5px;height:10px;background-color:#AEAEB2;border-radius:1.25px;display:inline-block;"></span>
              <span style="width:2.5px;height:4px;background-color:#AEAEB2;border-radius:1.25px;display:inline-block;"></span>
            </span>
            <span>${formattedDuration} &middot; Audio avec transcription</span>
          </div>
        `;
      }

      if (data.title) {
        newHtml += `<h1>${escapeHtml(data.title)}</h1>`;
      }

      data.sections.forEach((section: { heading: string; text: string; photoIds?: string[] }) => {
        if (section.heading) {
          newHtml += `<h2>${escapeHtml(section.heading)}</h2>`;
        }
        if (section.text) {
          newHtml += `<p>${escapeHtml(section.text)}</p>`;
        }
        (section.photoIds || []).forEach((pid) => {
          const img = imageById.get(pid);
          if (img) {
            newHtml += buildImageHTML(img.dataUrl, img.label, img.id);
          }
        });
      });

      if (data.title) setTitle(data.title);
      setIsEnriched(true);
      setContent(newHtml);
      richText.current?.setContentHTML(newHtml);

      // Une fois le contenu injecté, on relance le regroupement d'images
      // adjacentes pour retrouver la mise en page en grille 2x2.
      setTimeout(() => {
        richText.current?.injectJavascript(`
          (function() {
            if (typeof window.groupAdjacentImages === 'function') {
              window.groupAdjacentImages();
            }
            if (typeof window.scheduleMeasure === 'function') {
              window.scheduleMeasure(100);
            }
          })();
        `);
      }, 300);
    } catch (err: any) {
      console.error('Enrich Note Error:', err);
      if (err.context && typeof err.context.json === 'function') {
        try {
          const body = await err.context.json();
          console.error("Détails Edge Function:", body);
          alert(`Erreur détaillée: ${JSON.stringify(body)}`);
          return;
        } catch(e) {}
      }
      alert(`Erreur lors de l'amélioration de la note : ${err.message}`);
    } finally {
      setIsEnriching(false);
    }
  };

  const escapeHtml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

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
            <TouchableOpacity
              style={styles.circleButton}
              onPress={() => richText.current?.sendAction(actions.undo, 'result')}
              disabled={!canUndo}
            >
              <Undo2 size={24} color="#FFFFFF" strokeWidth={1.5} opacity={canUndo ? 1 : 0.4} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.circleButton}
              onPress={() => richText.current?.sendAction(actions.redo, 'result')}
              disabled={!canRedo}
            >
              <Redo2 size={24} color="#FFFFFF" strokeWidth={1.5} opacity={canRedo ? 1 : 0.4} />
            </TouchableOpacity>

            <Dropdown>
              <Dropdown.Trigger style={styles.circleButton}>
                <MoreVertical size={24} color="#FFFFFF" strokeWidth={1.5} />
              </Dropdown.Trigger>
              <Dropdown.Content style={styles.dropdownContent} position="auto">
                {/* ── Liste d'actions ── */}
                <View style={styles.actionListContainer}>
                  <Dropdown.Item
                    style={[styles.actionItem, styles.actionItemBorder]}
                    onPress={handleMoveNote}
                  >
                    <FolderOutput size={20} color="#FFFFFF" strokeWidth={1.5} />
                    <Text style={styles.actionText}>Déplacer la note</Text>
                  </Dropdown.Item>
                  <Dropdown.Item
                    style={[styles.actionItem, styles.actionItemBorder]}
                    onPress={handleShare}
                  >
                    <Share2 size={20} color="#FFFFFF" strokeWidth={1.5} />
                    <Text style={styles.actionText}>Partager</Text>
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

            {(title.trim() !== '' || (content && content !== '<p><br></p>' && content.trim().length > 0)) && (
              <TouchableOpacity
                style={styles.circleButton}
                onPress={handleSaveNote}
                disabled={isSaving || isSaved}
              >
                {isSaving
                  ? <ActivityIndicator size="small" color="#0A84FF" />
                  : <CheckCircle2 size={24} color={isSaved ? '#30D158' : '#FFFFFF'} strokeWidth={1.5} />
                }
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* ── Titre fixe en haut ── */}
        <View style={styles.topContent}>
          {!isEnriched && audioMetadata && (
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

          {!isEnriched && (
            <TextInput
              style={styles.titleInput}
              placeholder="Titre de la note"
              placeholderTextColor="#48484A"
              value={title}
              onChangeText={setTitle}
              maxLength={100}
              autoFocus
            />
          )}

          {!isEnriched && (transcriptionText || content.includes('note-image-block')) && (
            <TouchableOpacity
              style={styles.enrichButton}
              onPress={enrichNote}
              disabled={isEnriching}
              activeOpacity={0.8}
            >
              {isEnriching ? (
                <ActivityIndicator size="small" color="#C084FC" />
              ) : (
                <Sparkles size={14} color="#C084FC" />
              )}
              <Text style={styles.enrichButtonText}>
                {isEnriching ? 'Amélioration en cours…' : 'Améliorer ma note'}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* ── Éditeur (flex:1, scroll interne) ── */}
        <RichEditor
          ref={richText}
          style={styles.richEditor}
          placeholder="Prendre des notes"
          initialContentHTML={content}
          scrollEnabled={true}
          useContainer={false}
          onChange={setContent}
          onMessage={(data: any) => {
            if (!data) return;
            if (data.type === 'COMMAND_STATUS') {
              setCanUndo(data.undo);
              setCanRedo(data.redo);
              setIsPoscaActive(!!data.isPosca);
              setIsCaveatActive(!!data.isCaveat);
              setIsAgathaActive(!!data.isAgatha);
              setIsYukiActive(!!data.isYuki);
            } else if (data.type === 'IMAGE_OPTIONS') {
              setClickedImageId(data.id);
              setRenameValue(data.label);
              setIsImageOptionsSheetVisible(true);
            } else if (data.type === 'OPEN_AUDIO_SHEET') {
              setIsAudioSheetVisible(true);
            } else if (data.type === 'HEIGHT_UPDATE') {
              // ignoré avec flex:1
            } else if (data.type === 'CONTENT_CHANGE') {
              if (data.data) setContent(data.data);
            } else if (data.type === 'EXTRACTED_IMAGES') {
              if (extractResolverRef.current) {
                extractResolverRef.current(data.data || []);
                extractResolverRef.current = null;
              }
            }
          }}
          editorInitializedCallback={() => {
            richText.current?.injectJavascript(
              'window._POSCA_FONT_B64="' + POSCA_FONT_BASE64.replace(/[\r\n\s]+/g, '') + '";' +
              'window._CAVEAT_FONT_B64="' + CAVEAT_FONT_BASE64.replace(/[\r\n\s]+/g, '') + '";' +
              'window._AGATHA_FONT_B64="' + AGATHA_FONT_BASE64.replace(/[\r\n\s]+/g, '') + '";' +
              'window._YUKI_FONT_B64="' + YUKI_FONT_BASE64.replace(/[\r\n\s]+/g, '') + '";'
            );
            setTimeout(() => richText.current?.injectJavascript(EDITOR_INIT_SCRIPT), 150);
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
              padding: 0 20px 100px 20px;
              margin-top: 0px;
              body {
                font-size: 16px;
                line-height: 24px;
                color: #E5E5EA;
              }
              h1 {
                font-size: 28px;
                font-weight: 700;
                color: #FFFFFF;
                margin-top: 8px;
                margin-bottom: 16px;
                line-height: 1.25;
              }
              h2 {
                font-size: 20px;
                font-weight: bold;
                color: #FFFFFF;
                margin-top: 20px;
                margin-bottom: 10px;
                line-height: 1.3;
              }
              p {
                font-size: 16px;
                line-height: 24px;
                color: #E5E5EA;
                margin-bottom: 12px;
              }
              input[type="checkbox"] {
                width: 18px; height: 18px;
                margin-right: 8px;
                vertical-align: middle;
                accent-color: #0A84FF;
              }
              .x-todo-box { margin-right: 14px !important; }
              li { margin-bottom: 12px !important; }
              .options-btn {
                position: absolute; top: 12px; right: 12px;
                background-color: rgba(0,0,0,0.65);
                border: none; width: 30px; height: 30px;
                border-radius: 15px; display: flex;
                align-items: center; justify-content: center;
                color: white; font-size: 16px; font-weight: bold;
                cursor: pointer; outline: none;
                -webkit-tap-highlight-color: transparent;
              }
            `,
          }}
        />

        {/* ── Barres d'outils ── */}
        {isKeyboardVisible ? (
          <View style={styles.bottomToolbarContainer}>
            <View style={styles.bottomToolbar}>
              <TouchableOpacity style={styles.toolbarButton} onPress={takePhoto}>
                <Camera size={22} color="#D1D1D6" strokeWidth={1.5} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.toolbarButton} onPress={selectPhoto}>
                <ImageIcon size={22} color="#D1D1D6" strokeWidth={1.5} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.toolbarButton} onPress={() => richText.current?.sendAction(actions.checkboxList, 'result')}>
                <ListTodo size={22} color="#D1D1D6" strokeWidth={1.5} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.toolbarButton} onPress={() => setIsVoiceMenuVisible(true)}>
                {isLoading ? <ActivityIndicator size="small" color="#0A84FF" /> : <Mic size={22} color="#D1D1D6" strokeWidth={1.5} />}
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.floatingBottomBar}>
            <TouchableOpacity style={styles.floatingBtn} onPress={selectPhoto}>
              <ImageIcon size={22} color="#FFFFFF" strokeWidth={1.5} />
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.floatingBtn} onPress={takePhoto}>
              <Camera size={22} color="#FFFFFF" strokeWidth={1.5} />
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.floatingBtn} onPress={() => setIsVoiceMenuVisible(true)}>
              <Mic size={22} color="#FFFFFF" strokeWidth={1.5} />
            </TouchableOpacity>
          </View>
        )}

      </KeyboardAvoidingView>

      {/* ── Modaux & sheets ── */}

      <RecordingBottomSheet
        isVisible={isSheetVisible}
        onClose={() => setIsSheetVisible(false)}
        onRecordingComplete={(uri, duration) => {
          setIsSheetVisible(false);
          setAudioUri(uri);
          setAudioMetadata({ duration: duration !== undefined ? duration : 60 });
          getTranscription(uri);
        }}
      />

      <Modal
        visible={isVoiceMenuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsVoiceMenuVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setIsVoiceMenuVisible(false)}
        >
          <Animated.View entering={SlideInDown.duration(200)} exiting={SlideOutDown.duration(200)} style={styles.cameraSheetContainer}>
            <View style={styles.cameraSheetContent}>
              <TouchableOpacity style={styles.cameraSheetButton} onPress={() => {
                setIsVoiceMenuVisible(false);
                setIsSheetVisible(true);
              }}>
                <Mic size={26} color="#FFFFFF" strokeWidth={1.5} />
                <Text style={styles.cameraSheetButtonText}>Enregistrer un vocal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.cameraSheetButton} onPress={selectAudioFile}>
                <Ionicons name="folder-outline" size={26} color="#FFFFFF" />
                <Text style={styles.cameraSheetButtonText} numberOfLines={1}>Sélectionner un audio existant</Text>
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
            richText.current?.injectJavascript(`
              (function() {
                var el = document.querySelector('.audio-indicator');
                if (el) el.remove();
                var editorEl = document.querySelector('.pell-content');
                if (editorEl) {
                  window.ReactNativeWebView.postMessage(JSON.stringify({
                    type: 'CONTENT_CHANGE', data: editorEl.innerHTML
                  }));
                }
              })();
            `);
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
            <Text style={styles.sheetTitle}>Options de l&apos;image</Text>
            <View style={styles.sheetMenu}>
              <TouchableOpacity style={styles.sheetMenuItem} onPress={() => { setIsImageOptionsSheetVisible(false); setIsRenameDialogVisible(true); }}>
                <Ionicons name="pencil-outline" size={20} color="#FFFFFF" />
                <Text style={styles.sheetMenuText}>Renommer</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.sheetMenuItem} onPress={handleReplaceInlineImage}>
                <Ionicons name="image-outline" size={20} color="#FFFFFF" />
                <Text style={styles.sheetMenuText}>Remplacer</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.sheetMenuItem} onPress={handleCropInlineImage}>
                <Ionicons name="crop-outline" size={20} color="#FFFFFF" />
                <Text style={styles.sheetMenuText}>Rogner</Text>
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
            <Text style={styles.dialogTitle}>Renommer l&apos;image</Text>
            <TextInput
              style={styles.dialogInput}
              value={renameValue}
              onChangeText={setRenameValue}
              placeholder="Nom de l&apos;image"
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
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, height: 60 },
  circleButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1C1C1E', justifyContent: 'center', alignItems: 'center' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  scrollContainer: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingTop: 0, paddingBottom: 16 },
  topContent: { paddingHorizontal: 20, paddingTop: 0, paddingBottom: 4 },
  titleInput: { fontSize: 28, fontWeight: '700', color: '#FFFFFF', marginBottom: 0, paddingHorizontal: 0 },
  richEditor: { flex: 1, minHeight: 200 },
  floatingBottomBar: { position: 'absolute', bottom: 30, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12 },
  floatingBtn: { width: 60, height: 40, borderRadius: 20, backgroundColor: '#1C1C1E', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#2C2C2E' },
  bottomToolbarContainer: { width: '100%', backgroundColor: 'transparent', alignItems: 'center' },
  bottomToolbar: { flexDirection: 'row', width: '100%', height: 50, backgroundColor: '#1C1C1E', borderTopWidth: 1, borderTopColor: '#333336', justifyContent: 'space-around', alignItems: 'center' },
  toolbarButton: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },
  fontBubbleContainer: { flexDirection: 'row', backgroundColor: 'rgba(28, 28, 30, 0.95)', borderRadius: 20, borderWidth: 1, borderColor: '#333336', paddingHorizontal: 8, paddingVertical: 6, gap: 8, alignSelf: 'center', marginBottom: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 3.84, elevation: 5 },
  fontBubbleItem: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255, 255, 255, 0.05)', justifyContent: 'center', alignItems: 'center' },
  fontBubbleItemActive: { backgroundColor: '#0A84FF' },
  fontBubbleText: { color: '#FFFFFF', fontSize: 14, fontWeight: '500' },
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
  audioIndicatorContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, marginTop: 4 },
  audioIndicatorText: { color: '#AEAEB2', fontSize: 12, fontWeight: '400' },
  enrichButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: 'rgba(124, 58, 237, 0.08)', borderWidth: 1, borderColor: 'rgba(124, 58, 237, 0.3)', borderRadius: 14, height: 28, paddingHorizontal: 12, marginTop: 8, marginBottom: 20, alignSelf: 'flex-start' },
  enrichButtonText: { color: '#C084FC', fontSize: 12, fontWeight: '500' },
  customWaveform: { flexDirection: 'row', alignItems: 'center', gap: 3, marginRight: 8 },
  waveBar: { width: 2.5, backgroundColor: '#AEAEB2', borderRadius: 1.25 },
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