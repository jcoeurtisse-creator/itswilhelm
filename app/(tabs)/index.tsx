import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, ActivityIndicator, ScrollView, TextInput, Dimensions, Modal, FlatList, Platform } from 'react-native';
import { useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LayoutGrid, Rows2, Check, Plus } from 'lucide-react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import * as NavigationBar from 'expo-navigation-bar';
import { supabase } from '@/lib/supabase';
import { RecordingBottomSheet } from '@/components/RecordingBottomSheet';
import { useRouter } from 'expo-router';
import { AnimatedSidebarIcon } from '@/components/AnimatedSidebarIcon';
import { Sidebar, SectionType } from '@/components/Sidebar';
import FolderCard from '@/components/FolderCard';
import { useTheme, palettes } from '@/lib/ThemeContext';

const { width } = Dimensions.get('window');

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { theme, themeMode } = useTheme();
  const isChantier = themeMode === 'chantier';

  const [activeSection, setActiveSection] = useState<SectionType>('notes');
  const [searchQuery, setSearchQuery] = useState('');
  const [transcription, setTranscription] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSheetVisible, setIsSheetVisible] = useState(false);
  const [tempUri, setTempUri] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const [viewMode, setViewMode] = useState<'card' | 'grid'>('card');
  const [isDropdownVisible, setIsDropdownVisible] = useState(false);
  const [notes, setNotes] = useState<any[]>([]);
  const [folders, setFolders] = useState<any[]>([]);
  const [isFetchingNotes, setIsFetchingNotes] = useState(true);
  const [selectedFolderId, setSelectedFolderId] = useState<number | null>(null);
  const [isCreateFolderModalVisible, setIsCreateFolderModalVisible] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  useEffect(() => { fetchNotes(); }, []);

  // Adapter la NavigationBar Android à la couleur du thème actif
  useEffect(() => {
    if (Platform.OS === 'android') {
      NavigationBar.setBackgroundColorAsync(theme.background);
      NavigationBar.setButtonStyleAsync(isChantier ? 'dark' : 'light');
    }
  }, [theme]);

  const fetchNotes = async () => {
    setIsFetchingNotes(true);
    try {
      const { data, error } = await supabase
        .from('transcriptions')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setNotes(data || []);
    } catch (err: any) {
      console.error('Fetch Notes Error:', err);
    } finally {
      setIsFetchingNotes(false);
    }
  };

  const getTranscription = async (uri: string) => {
    setIsLoading(true);
    setTempUri(uri);
    setIsSaved(false);
    try {
      const formData = new FormData();
      // @ts-ignore
      formData.append('file', { uri, type: 'audio/m4a', name: 'audio.m4a' });
      const { data, error: functionError } = await supabase.functions.invoke('whisper-stt', { body: formData });
      if (functionError) throw functionError;
      setTranscription(data.text || 'Aucun texte détecté');
    } catch (err: any) {
      setTranscription(`Erreur: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const saveToHistory = async () => {
    if (!tempUri || !transcription) return;
    setIsLoading(true);
    try {
      const fileName = `audio_${Date.now()}.m4a`;
      const fileData = new FormData();
      // @ts-ignore
      fileData.append('file', { uri: tempUri, name: fileName, type: 'audio/m4a' });
      const { error: uploadError } = await supabase.storage.from('audio-transcriptions').upload(fileName, fileData);
      if (uploadError) throw uploadError;
      const { data: { publicUrl } } = supabase.storage.from('audio-transcriptions').getPublicUrl(fileName);
      const { data: { user } } = await supabase.auth.getUser();
      const { error: dbError } = await supabase.from('transcriptions').insert({
        user_id: user?.id || null, audio_url: publicUrl, content: transcription,
        title: `Note vocale du ${new Date().toLocaleDateString()}`
      });
      if (dbError) throw dbError;
      setIsSaved(true);
      fetchNotes();
      alert("Enregistré avec succès !");
    } catch (err: any) {
      alert(`Erreur : ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  let displayedNotes: any[] = [];
  if (selectedFolderId) {
    displayedNotes = notes.filter(n => n.folder_id === selectedFolderId);
  } else if (activeSection === 'historique_vocal') {
    displayedNotes = notes.filter(n => n.audio_url);
  } else if (activeSection === 'notes') {
    displayedNotes = notes.filter(n => !n.audio_url);
  } else if (activeSection === 'projets') {
    displayedNotes = folders;
  }

  // Mode Chantier = 1 colonne pleine largeur. Mode Bureau = grille ou carte selon viewMode.
  const isFolderView = activeSection === 'projets' && !selectedFolderId;
  const numColumns = isChantier ? 1 : (isFolderView || viewMode === 'grid' ? 2 : 1);

  const s = getStyles(theme, isChantier);

  const renderHeader = () => (
    <>
      <View style={s.topNav}>
        <TouchableOpacity
          style={s.navButton}
          onPress={() => selectedFolderId ? setSelectedFolderId(null) : setIsSidebarOpen(!isSidebarOpen)}
          activeOpacity={0.7}
        >
          {selectedFolderId
            ? <Ionicons name="arrow-back" size={24} color={theme.text} />
            : <AnimatedSidebarIcon isOpen={isSidebarOpen} />}
        </TouchableOpacity>

        {!selectedFolderId && (
          <View style={s.segmentedControl}>
            <TouchableOpacity
              onPress={() => setActiveSection('notes')}
              style={[s.segment, activeSection === 'notes' && s.segmentActive]}
            >
              <Text style={[s.segmentText, activeSection === 'notes' && { color: theme.accent }]}>Notes</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setActiveSection('projets')}
              style={[s.segment, activeSection === 'projets' && s.segmentActive]}
            >
              <Text style={[s.segmentText, activeSection === 'projets' && { color: theme.text }]}>Dossier</Text>
            </TouchableOpacity>
          </View>
        )}

        <TouchableOpacity style={s.navButton} onPress={() => setIsDropdownVisible(true)}>
          {viewMode === 'card' && <Rows2 size={22} color={theme.text} strokeWidth={1.5} />}
          {viewMode === 'grid' && <LayoutGrid size={22} color={theme.text} strokeWidth={1.5} />}
        </TouchableOpacity>
      </View>

      <View style={s.titleRow}>
        <View style={s.titleContainer}>
          <Text style={s.title}>
            {selectedFolderId
              ? folders.find(f => f.id === selectedFolderId)?.title
              : activeSection === 'notes' ? 'Toutes les notes'
              : activeSection === 'projets' ? 'Dossier'
              : activeSection === 'historique_vocal' ? 'Historique vocal'
              : 'Supprimé récemment'}
          </Text>
          <Text style={s.subtitle}>Aujourd&apos;hui</Text>
        </View>

        {activeSection === 'projets' && !selectedFolderId && (
          <TouchableOpacity style={s.addFolderBtn} activeOpacity={0.7} onPress={() => setIsCreateFolderModalVisible(true)}>
            <Plus size={28} color={theme.text} strokeWidth={1} />
          </TouchableOpacity>
        )}
      </View>
    </>
  );

  const renderNote = ({ item }: { item: any }) => {
    const dateStr = new Date(item.created_at).toLocaleString('fr-FR', {
      hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short'
    });
    const cleanContent = item.content ? item.content.replace(/<[^>]*>?/gm, '').trim() : '';

    if (isFolderView) {
      return <FolderCard title={item.title} count={item.notes_count ?? 0} onPress={() => setSelectedFolderId(item.id)} />;
    }

    if (viewMode === 'card' || isChantier) {
      return (
        <TouchableOpacity style={s.noteCardCard} activeOpacity={0.7} onPress={() => {}}>
          <Text style={s.noteCardTitle} numberOfLines={1}>{item.title}</Text>
          <Text style={s.noteCardPreview} numberOfLines={3}>{cleanContent}</Text>
          <Text style={s.noteDate}>{dateStr}</Text>
        </TouchableOpacity>
      );
    } else {
      return (
        <TouchableOpacity style={s.noteGridCard} activeOpacity={0.7} onPress={() => {}}>
          <Text style={s.noteGridTitle} numberOfLines={1}>{item.title}</Text>
          <Text style={s.noteGridPreview} numberOfLines={6}>{cleanContent}</Text>
        </TouchableOpacity>
      );
    }
  };

  return (
    <SafeAreaView style={s.safeArea} edges={['top', 'left', 'right']}>
      <View style={s.container}>
        <View style={s.mainContent}>
          {transcription && !isSaved ? (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>
              {renderHeader()}
              <Text style={s.transcriptionText}>{transcription}</Text>
              <TouchableOpacity style={s.saveButton} onPress={saveToHistory}>
                <Ionicons name="cloud-upload-outline" size={20} color="white" />
                <Text style={s.saveButtonText}>Sauvegarder dans l&apos;historique</Text>
              </TouchableOpacity>
            </ScrollView>
          ) : isFetchingNotes ? (
            <View>
              {renderHeader()}
              <ActivityIndicator size="large" color={theme.text} style={{ marginTop: 40 }} />
            </View>
          ) : (
            <FlatList
              key={`${viewMode}-${activeSection}-${themeMode}`}
              ListHeaderComponent={renderHeader}
              data={displayedNotes}
              keyExtractor={(item) => item.id.toString()}
              renderItem={renderNote}
              numColumns={numColumns}
              columnWrapperStyle={numColumns === 2 ? { justifyContent: 'space-between' } : undefined}
              contentContainerStyle={{ paddingBottom: 20 }}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={() => (
                <View style={s.emptyState}>
                  <Text style={s.emptyText}>
                    {selectedFolderId ? 'Aucune note ajoutée pour le moment' : 'Aucune note pour le moment.'}
                  </Text>
                </View>
              )}
            />
          )}
        </View>

        <View style={[s.bottomBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <View style={s.searchBar}>
            <Ionicons name="search" size={20} color={theme.textSecondary} style={s.searchIcon} />
            <TextInput
              style={s.searchInput}
              placeholder="Rechercher"
              placeholderTextColor={theme.textSecondary}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
          <TouchableOpacity style={s.fab} onPress={() => router.push('/voice-command')}>
            <Ionicons name="pencil" size={24} color={isChantier ? '#FFFFFF' : theme.text} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Modal création de dossier */}
      <Modal transparent visible={isCreateFolderModalVisible} animationType="fade" onRequestClose={() => setIsCreateFolderModalVisible(false)}>
        <View style={s.modalOverlay}>
          <View style={s.modalContent}>
            <Text style={s.modalTitle}>Nouveau dossier</Text>
            <TextInput
              style={s.modalInput}
              placeholder="Nom du dossier"
              placeholderTextColor={theme.textSecondary}
              value={newFolderName}
              onChangeText={setNewFolderName}
              autoFocus
            />
            <View style={s.modalActions}>
              <TouchableOpacity style={s.modalButton} onPress={() => setIsCreateFolderModalVisible(false)}>
                <Text style={[s.modalButtonText, { color: theme.textSecondary }]}>Annuler</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.modalButton, { backgroundColor: theme.accent }]}
                onPress={() => {
                  if (newFolderName.trim()) {
                    setFolders([{ id: Date.now(), title: newFolderName.trim(), notes_count: 0, created_at: new Date().toISOString() }, ...folders]);
                    setNewFolderName('');
                    setIsCreateFolderModalVisible(false);
                  }
                }}
              >
                <Text style={[s.modalButtonText, { color: '#FFFFFF', fontWeight: '700' }]}>OK</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Dropdown ViewMode */}
      <Modal transparent visible={isDropdownVisible} animationType="none" onRequestClose={() => setIsDropdownVisible(false)}
        onDismiss={() => { if (Platform.OS === 'android') NavigationBar.setBackgroundColorAsync(theme.background); }}>
        <TouchableOpacity style={s.dropdownOverlay} activeOpacity={1} onPress={() => setIsDropdownVisible(false)}>
          <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={s.dropdownContainer}>
            <TouchableOpacity style={s.dropdownItem} onPress={() => { setViewMode('card'); setIsDropdownVisible(false); }}>
              <Rows2 size={20} color={viewMode === 'card' ? theme.accent : theme.textSecondary} />
              <Text style={[s.dropdownText, viewMode === 'card' && { color: theme.accent }]}>Vue en Carte</Text>
              {viewMode === 'card' && <Check size={16} color={theme.accent} style={{ marginLeft: 'auto' }} />}
            </TouchableOpacity>
            <TouchableOpacity style={s.dropdownItem} onPress={() => { setViewMode('grid'); setIsDropdownVisible(false); }}>
              <LayoutGrid size={20} color={viewMode === 'grid' ? theme.accent : theme.textSecondary} />
              <Text style={[s.dropdownText, viewMode === 'grid' && { color: theme.accent }]}>Vue en Grille</Text>
              {viewMode === 'grid' && <Check size={16} color={theme.accent} style={{ marginLeft: 'auto' }} />}
            </TouchableOpacity>
          </Animated.View>
        </TouchableOpacity>
      </Modal>

      <RecordingBottomSheet
        isVisible={isSheetVisible}
        onClose={() => setIsSheetVisible(false)}
        onRecordingComplete={(uri) => { setIsSheetVisible(false); getTranscription(uri); }}
      />

      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        activeSection={activeSection}
        onSectionChange={(section) => { setActiveSection(section); setIsSidebarOpen(false); }}
        counts={{ notes: 0, projets: 0, trash: 0, historique_vocal: notes.filter(n => n.audio_url).length }}
      />
    </SafeAreaView>
  );
}

// ─── Styles dynamiques selon le thème ────────────────────────────────────────
const getStyles = (theme: typeof palettes.bureau, isChantier: boolean) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.background },
  container: { flex: 1, paddingHorizontal: 16 },
  topNav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 12, paddingBottom: 12 },
  navButton: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: theme.navBtnBg, borderWidth: 1, borderColor: theme.border,
    justifyContent: 'center', alignItems: 'center',
  },
  segmentedControl: {
    flexDirection: 'row', backgroundColor: theme.navBtnBg,
    borderWidth: 1, borderColor: theme.border, borderRadius: 24, padding: 3, width: width * 0.55,
  },
  segment: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 20 },
  segmentActive: { backgroundColor: isChantier ? '#FFFFFF' : '#3A3A3E' },
  segmentText: { fontSize: 15, fontWeight: '500', color: theme.textSecondary },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, marginBottom: 16 },
  titleContainer: { flex: 1 },
  addFolderBtn: {
    width: 56, height: 56, borderRadius: 20, borderWidth: 1,
    borderColor: theme.border, justifyContent: 'center', alignItems: 'center', marginLeft: 16,
  },
  title: {
    fontSize: 36, color: theme.text,
    fontFamily: 'Barlow_700Bold',
    letterSpacing: isChantier ? 0 : -0.5,
  },
  subtitle: {
    fontSize: 18, color: theme.text, marginTop: 8,
    fontFamily: 'BarlowCondensed_600SemiBold',
  },
  mainContent: { flex: 1 },
  transcriptionText: { fontSize: 18, color: theme.text, lineHeight: 28 },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 40 },
  emptyText: { color: theme.textSecondary, fontSize: 16 },
  bottomBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, gap: 12 },
  searchBar: {
    flex: 1, flexDirection: 'row', alignItems: 'center',
    backgroundColor: theme.surface, borderRadius: 25, height: 50, paddingHorizontal: 16,
    borderWidth: isChantier ? 1.5 : 0, borderColor: theme.border,
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, color: theme.text, fontSize: 17 },
  fab: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: isChantier ? '#000000' : theme.surface,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 10, elevation: 5,
  },
  saveButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: theme.surface, paddingVertical: 14, paddingHorizontal: 20,
    borderRadius: 25, marginTop: 30,
  },
  saveButtonText: { color: theme.text, fontSize: 16, fontWeight: '600', marginLeft: 8 },
  /* Modals */
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: {
    width: '100%', maxWidth: 340, backgroundColor: theme.surface,
    borderRadius: 20, padding: 20,
    borderWidth: isChantier ? 1.5 : 0, borderColor: theme.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 10,
  },
  modalTitle: { fontSize: 20, fontWeight: '700', color: theme.text, marginBottom: 16, textAlign: 'center' },
  modalInput: {
    backgroundColor: isChantier ? '#F2F2F7' : '#2C2C2E',
    borderRadius: 12, padding: 12, color: theme.text, fontSize: 16, marginBottom: 20,
    borderWidth: isChantier ? 1 : 0, borderColor: theme.border,
  },
  modalActions: { flexDirection: 'row', gap: 12 },
  modalButton: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center', backgroundColor: theme.navBtnBg },
  modalButtonText: { fontSize: 16, fontWeight: '500' },
  /* Dropdown */
  dropdownOverlay: { flex: 1 },
  dropdownContainer: {
    position: 'absolute', top: 60, right: 16,
    backgroundColor: theme.surface,
    borderRadius: 16, paddingVertical: 8, width: 220,
    borderWidth: isChantier ? 1 : 0, borderColor: theme.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 8,
  },
  dropdownItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16 },
  dropdownText: { color: theme.textSecondary, fontSize: 16, marginLeft: 12 },
  /* Note Cards */
  noteCardCard: {
    backgroundColor: theme.surface, padding: 20, borderRadius: 20, marginBottom: 16,
    borderWidth: isChantier ? 2 : 0, borderColor: theme.border,
  },
  noteCardTitle: { color: theme.text, fontSize: 18, fontWeight: '700', marginBottom: 8 },
  noteCardPreview: { color: theme.textSecondary, fontSize: 15, lineHeight: 22, marginBottom: 12 },
  noteDate: { color: theme.textSecondary, fontSize: 13 },
  noteGridCard: {
    backgroundColor: theme.surface, padding: 18, borderRadius: 24, marginBottom: 12,
    width: (width - 32 - 12) / 2, height: 200,
  },
  noteGridTitle: { color: theme.text, fontSize: 16, fontFamily: 'Barlow_700Bold', marginBottom: 10 },
  noteGridPreview: { color: theme.textSecondary, fontSize: 14, lineHeight: 20, flex: 1 },
  // unused legacy keys kept to avoid errors
  noteListCard: { backgroundColor: theme.surface, padding: 16, borderRadius: 16, marginBottom: 12 },
  noteListHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  noteListTitle: { color: theme.text, fontSize: 16, fontWeight: '600', flex: 1, marginRight: 8 },
  noteListPreview: { color: theme.textSecondary, fontSize: 14 },
});
