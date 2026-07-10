import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, ActivityIndicator, ScrollView, TextInput, Dimensions, Modal, FlatList, Platform } from 'react-native';
import { useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { List, LayoutGrid, Rows2, Check } from 'lucide-react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import * as NavigationBar from 'expo-navigation-bar';
import { supabase } from '@/lib/supabase';
import { RecordingBottomSheet } from '@/components/RecordingBottomSheet';
import { useRouter } from 'expo-router';
import { AnimatedSidebarIcon } from '@/components/AnimatedSidebarIcon';
import { Sidebar, SectionType } from '@/components/Sidebar';

const { width } = Dimensions.get('window');

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [activeSection, setActiveSection] = useState<SectionType>('notes');
  const [searchQuery, setSearchQuery] = useState('');
  const [transcription, setTranscription] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSheetVisible, setIsSheetVisible] = useState(false);
  const [tempUri, setTempUri] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // Nouveaux états pour le menu et l'affichage
  const [viewMode, setViewMode] = useState<'list' | 'card' | 'grid'>('list');
  const [isDropdownVisible, setIsDropdownVisible] = useState(false);
  const [notes, setNotes] = useState<any[]>([]);
  const [isFetchingNotes, setIsFetchingNotes] = useState(true);

  // Récupérer les notes au montage
  useEffect(() => {
    fetchNotes();
  }, []);

  const fetchNotes = async () => {
    setIsFetchingNotes(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from('transcriptions')
        .select('*')
        // Si besoin de filtrer par user: .eq('user_id', user?.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setNotes(data || []);
    } catch (err: any) {
      console.error('Fetch Notes Error:', err);
    } finally {
      setIsFetchingNotes(false);
    }
  };

  // Étape 1 : Obtenir la transcription uniquement
  const getTranscription = async (uri: string) => {
    setIsLoading(true);
    setTempUri(uri);
    setIsSaved(false);
    try {
      const formData = new FormData();
      // @ts-ignore
      formData.append('file', {
        uri,
        type: 'audio/m4a',
        name: 'audio.m4a',
      });

      const { data, error: functionError } = await supabase.functions.invoke('whisper-stt', {
        body: formData,
      });

      if (functionError) throw functionError;
      setTranscription(data.text || "Aucun texte détecté");
    } catch (err: any) {
      console.error('Transcription Error:', err);
      setTranscription(`Erreur: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Étape 2 : Sauvegarder dans le Bucket et la DB
  const saveToHistory = async () => {
    if (!tempUri || !transcription) return;
    
    setIsLoading(true);
    try {
      const fileName = `audio_${Date.now()}.m4a`;
      const fileData = new FormData();
      // @ts-ignore
      fileData.append('file', {
        uri: tempUri,
        name: fileName,
        type: 'audio/m4a',
      });

      const { error: uploadError } = await supabase.storage
        .from('audio-transcriptions')
        .upload(fileName, fileData);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('audio-transcriptions')
        .getPublicUrl(fileName);

      const { data: { user } } = await supabase.auth.getUser();
      const { error: dbError } = await supabase.from('transcriptions').insert({
        user_id: user?.id || null,
        audio_url: publicUrl,
        content: transcription,
        title: `Note vocale du ${new Date().toLocaleDateString()}`
      });

      if (dbError) throw dbError;

      setIsSaved(true);
      fetchNotes(); // Rafraîchir la liste après sauvegarde
      alert('Enregistré avec succès dans l\'historique !');
    } catch (err: any) {
      console.error('Save Error:', err);
      alert(`Erreur lors de la sauvegarde: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Filtrer les notes en fonction de la section active
  let displayedNotes: any[] = [];
  if (activeSection === 'historique_vocal') {
    displayedNotes = notes.filter(n => n.audio_url);
  } else if (activeSection === 'notes') {
    displayedNotes = notes.filter(n => !n.audio_url);
  } else {
    displayedNotes = [];
  }

  // Header de la liste (qui va scroller avec le reste)
  const renderHeader = () => (
    <>
      <View style={styles.topNav}>
        <TouchableOpacity 
          style={styles.navButton}
          onPress={() => setIsSidebarOpen(!isSidebarOpen)}
          activeOpacity={0.7}
        >
          <AnimatedSidebarIcon isOpen={isSidebarOpen} />
        </TouchableOpacity>

        <View style={styles.segmentedControl}>
          <TouchableOpacity 
            onPress={() => setActiveSection('notes')}
            style={[styles.segment, activeSection === 'notes' && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, activeSection === 'notes' && styles.segmentTextActiveNotes]}>
              Notes
            </Text>
          </TouchableOpacity>
          <TouchableOpacity 
            onPress={() => setActiveSection('projets')}
            style={[styles.segment, activeSection === 'projets' && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, activeSection === 'projets' && styles.segmentTextActiveProjet]}>
              Tâches
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.navButton} onPress={() => setIsDropdownVisible(true)}>
          {viewMode === 'list' && <List size={22} color="#FFFFFF" strokeWidth={1.5} />}
          {viewMode === 'card' && <Rows2 size={22} color="#FFFFFF" strokeWidth={1.5} />}
          {viewMode === 'grid' && <LayoutGrid size={22} color="#FFFFFF" strokeWidth={1.5} />}
        </TouchableOpacity>
      </View>

      <View style={styles.titleContainer}>
        <Text style={styles.title}>
          {activeSection === 'notes' ? 'Toutes les notes' : 
           activeSection === 'projets' ? 'Toutes les tâches' : 
           activeSection === 'historique_vocal' ? 'Historique vocal' :
           'Supprimé récemment'}
        </Text>
        <Text style={styles.subtitle}>Aujourd'hui</Text>
      </View>
    </>
  );

  // Rendu d'une note selon le mode de vue
  const renderNote = ({ item }: { item: any }) => {
    const dateStr = new Date(item.created_at).toLocaleString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: 'short'
    });

    // Nettoyage rapide des balises HTML si la note en contient
    const cleanContent = item.content ? item.content.replace(/<[^>]*>?/gm, '').trim() : '';

    if (viewMode === 'list') {
      return (
        <TouchableOpacity style={styles.noteListCard} activeOpacity={0.7} onPress={() => {/* TODO: Ouvrir la note */}}>
          <View style={styles.noteListHeader}>
            <Text style={styles.noteListTitle} numberOfLines={1}>{item.title}</Text>
            <Text style={styles.noteDate}>{dateStr}</Text>
          </View>
          <Text style={styles.noteListPreview} numberOfLines={1}>{cleanContent}</Text>
        </TouchableOpacity>
      );
    } else if (viewMode === 'card') {
      return (
        <TouchableOpacity style={styles.noteCardCard} activeOpacity={0.7} onPress={() => {/* TODO: Ouvrir la note */}}>
          <Text style={styles.noteCardTitle} numberOfLines={1}>{item.title}</Text>
          <Text style={styles.noteCardPreview} numberOfLines={3}>{cleanContent}</Text>
          <Text style={styles.noteDate}>{dateStr}</Text>
        </TouchableOpacity>
      );
    } else {
      // grid
      return (
        <TouchableOpacity style={styles.noteGridCard} activeOpacity={0.7} onPress={() => {/* TODO: Ouvrir la note */}}>
          <Text style={styles.noteGridTitle} numberOfLines={2}>{item.title}</Text>
          <Text style={styles.noteGridPreview} numberOfLines={4}>{cleanContent}</Text>
          <Text style={styles.noteDate}>{dateStr}</Text>
        </TouchableOpacity>
      );
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.container}>
        
        {/* Main Content (inclut maintenant le Header pour qu'il scrolle) */}
        <View style={styles.mainContent}>
          {transcription && !isSaved ? (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>
              {renderHeader()}
              <Text style={styles.transcriptionText}>{transcription}</Text>
              
              <TouchableOpacity style={styles.saveButton} onPress={saveToHistory}>
                <Ionicons name="cloud-upload-outline" size={20} color="white" />
                <Text style={styles.saveButtonText}>Sauvegarder dans l'historique</Text>
              </TouchableOpacity>
            </ScrollView>
          ) : isFetchingNotes ? (
            <View>
              {renderHeader()}
              <ActivityIndicator size="large" color="#FFF" style={{ marginTop: 40 }} />
            </View>
          ) : (
            <FlatList
              key={viewMode} // Force le re-render si on change de numColumns
              ListHeaderComponent={renderHeader}
              data={displayedNotes}
              keyExtractor={(item) => item.id.toString()}
              renderItem={renderNote}
              numColumns={viewMode === 'grid' ? 2 : 1}
              columnWrapperStyle={viewMode === 'grid' ? { justifyContent: 'space-between' } : undefined}
              contentContainerStyle={{ paddingBottom: 20 }}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={() => (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyText}>Aucune note pour le moment.</Text>
                </View>
              )}
            />
          )}
        </View>

        {/* Bottom Interaction Area (Fixe en bas) */}
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <View style={styles.searchBar}>
            <Ionicons name="search" size={20} color="#8E8E93" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Rechercher"
              placeholderTextColor="#8E8E93"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>

          <TouchableOpacity 
            style={styles.fab}
            onPress={() => router.push('/voice-command')}
          >
            <Ionicons name="pencil" size={24} color="#FFF" />
          </TouchableOpacity>
        </View>

      </View>

      {/* Modaux et Overlays */}

      {/* Menu déroulant pour le ViewMode */}
      <Modal 
        transparent 
        visible={isDropdownVisible} 
        animationType="none" 
        onRequestClose={() => setIsDropdownVisible(false)}
        onDismiss={() => {
          if (Platform.OS === 'android') {
            NavigationBar.setBackgroundColorAsync('#000000');
          }
        }}
      >
        <TouchableOpacity 
          style={styles.dropdownOverlay} 
          activeOpacity={1} 
          onPress={() => setIsDropdownVisible(false)}
        >
          <Animated.View 
            entering={FadeIn.duration(150)} 
            exiting={FadeOut.duration(150)} 
            style={styles.dropdownContainer}
          >
            <TouchableOpacity style={styles.dropdownItem} onPress={() => { setViewMode('list'); setIsDropdownVisible(false); }}>
              <List size={20} color={viewMode === 'list' ? '#0A84FF' : '#D1D1D6'} />
              <Text style={[styles.dropdownText, viewMode === 'list' && styles.dropdownTextActive]}>Vue en liste</Text>
              {viewMode === 'list' && <Check size={16} color="#0A84FF" style={{marginLeft: 'auto'}} />}
            </TouchableOpacity>
            <TouchableOpacity style={styles.dropdownItem} onPress={() => { setViewMode('card'); setIsDropdownVisible(false); }}>
              <Rows2 size={20} color={viewMode === 'card' ? '#0A84FF' : '#D1D1D6'} />
              <Text style={[styles.dropdownText, viewMode === 'card' && styles.dropdownTextActive]}>Vue carte</Text>
              {viewMode === 'card' && <Check size={16} color="#0A84FF" style={{marginLeft: 'auto'}} />}
            </TouchableOpacity>
            <TouchableOpacity style={styles.dropdownItem} onPress={() => { setViewMode('grid'); setIsDropdownVisible(false); }}>
              <LayoutGrid size={20} color={viewMode === 'grid' ? '#0A84FF' : '#D1D1D6'} />
              <Text style={[styles.dropdownText, viewMode === 'grid' && styles.dropdownTextActive]}>Vue en grille</Text>
              {viewMode === 'grid' && <Check size={16} color="#0A84FF" style={{marginLeft: 'auto'}} />}
            </TouchableOpacity>
          </Animated.View>
        </TouchableOpacity>
      </Modal>

      <RecordingBottomSheet 
        isVisible={isSheetVisible}
        onClose={() => setIsSheetVisible(false)}
        onRecordingComplete={(uri) => {
          setIsSheetVisible(false);
          getTranscription(uri);
        }}
      />

      <Sidebar 
        isOpen={isSidebarOpen} 
        onClose={() => setIsSidebarOpen(false)} 
        activeSection={activeSection}
        onSectionChange={(section) => {
          setActiveSection(section);
          setIsSidebarOpen(false);
        }}
        counts={{
          notes: 0, // Comme demandé, on laisse à 0 pour le moment
          projets: 0,
          trash: 0,
          historique_vocal: notes.filter(n => n.audio_url).length // Seul l'historique vocal compte ses notes
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { 
    flex: 1, 
    backgroundColor: '#000000' 
  },
  container: { 
    flex: 1,
    paddingHorizontal: 16,
  },
  topNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12, // Ajout d'un peu de padding vu qu'il est dans la liste maintenant
    paddingBottom: 12,
  },
  navButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#242426',
    borderWidth: 1,
    borderColor: '#3A3A3C',
    justifyContent: 'center',
    alignItems: 'center',
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: '#242426',
    borderWidth: 1,
    borderColor: '#3A3A3C',
    borderRadius: 24,
    padding: 3,
    width: width * 0.55,
  },
  segment: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 20,
  },
  segmentActive: {
    backgroundColor: '#3A3A3E',
  },
  segmentText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#D1D1D6',
  },
  segmentTextActiveNotes: {
    color: '#0A84FF',
  },
  segmentTextActiveProjet: {
    color: '#FFFFFF',
  },
  titleContainer: {
    marginTop: 6,
    marginBottom: 16,
  },
  title: {
    fontSize: 36,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
    marginTop: 8,
  },
  mainContent: {
    flex: 1,
  },
  transcriptionText: { 
    fontSize: 18, 
    color: '#FFF', 
    lineHeight: 28,
    fontWeight: '400',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 40,
  },
  emptyText: {
    color: '#8E8E93',
    fontSize: 16,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    gap: 12,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1C1C1E',
    borderRadius: 25,
    height: 50,
    paddingHorizontal: 16,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    color: '#FFF',
    fontSize: 17,
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#1C1C1E',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1C1C1E',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 25,
    marginTop: 30,
  },
  saveButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  /* --- Dropdown Styles --- */
  dropdownOverlay: {
    flex: 1,
  },
  dropdownContainer: {
    position: 'absolute',
    top: 60,
    right: 16,
    backgroundColor: '#1C1C1E',
    borderRadius: 16,
    paddingVertical: 8,
    width: 220,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  dropdownText: {
    color: '#D1D1D6',
    fontSize: 16,
    marginLeft: 12,
  },
  dropdownTextActive: {
    color: '#0A84FF',
    fontWeight: '500',
  },
  /* --- Note Cards Styles --- */
  noteListCard: {
    backgroundColor: '#1C1C1E',
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
  },
  noteListHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  noteListTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
    marginRight: 8,
  },
  noteDate: {
    color: '#8E8E93',
    fontSize: 13,
  },
  noteListPreview: {
    color: '#A1A1A6',
    fontSize: 14,
  },
  noteCardCard: {
    backgroundColor: '#1C1C1E',
    padding: 20,
    borderRadius: 20,
    marginBottom: 16,
  },
  noteCardTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  noteCardPreview: {
    color: '#D1D1D6',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 12,
  },
  noteGridCard: {
    backgroundColor: '#1C1C1E',
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
    width: (width - 32 - 12) / 2, // 32 for screen padding, 12 for gap
    height: 180,
  },
  noteGridTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 6,
  },
  noteGridPreview: {
    color: '#A1A1A6',
    fontSize: 13,
    lineHeight: 18,
    flex: 1,
  },
});
