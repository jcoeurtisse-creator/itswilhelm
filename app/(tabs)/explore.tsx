import React, { useEffect, useState } from 'react';
import { StyleSheet, View, Text, FlatList, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { TranscriptionBottomSheet } from '@/components/TranscriptionBottomSheet';
import { Fonts } from '@/constants/theme';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

interface AudioLog {
  id: string;
  created_at: string;
  audio_url: string;
  content: string;
  title: string;
}

export default function HistoryScreen() {
  const [logs, setLogs] = useState<AudioLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedLog, setSelectedLog] = useState<AudioLog | null>(null);

  const fetchLogs = async () => {
    try {
      const { data, error } = await supabase
        .from('transcriptions')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setLogs(data || []);
    } catch (error) {
      console.error('Error fetching logs:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const onRefresh = () => {
    setIsRefreshing(true);
    fetchLogs();
  };

  const WaveformIcon = () => (
    <View style={styles.waveformContainer}>
      <View style={[styles.waveBar, { height: 12 }]} />
      <View style={[styles.waveBar, { height: 18 }]} />
      <View style={[styles.waveBar, { height: 26 }]} />
      <View style={[styles.waveBar, { height: 18 }]} />
      <View style={[styles.waveBar, { height: 12 }]} />
    </View>
  );

  const renderItem = ({ item }: { item: AudioLog }) => (
    <TouchableOpacity 
      style={styles.logItem}
      onPress={() => setSelectedLog(item)}
    >
      <View style={styles.logIcon}>
        <WaveformIcon />
      </View>
      <View style={styles.logInfo}>
        <Text style={styles.logTitle}>{item.title}</Text>
        <Text style={styles.logDate}>{new Date(item.created_at).toLocaleString()}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color="#CCC" />
    </TouchableOpacity>
  );

  return (
    <ThemedView style={styles.container}>
      <View style={styles.header}>
        <ThemedText type="title" style={styles.headerTitle}>Historique</ThemedText>
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#007AFF" />
        </View>
      ) : logs.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="document-text-outline" size={64} color="#CCC" />
          <Text style={styles.emptyText}>Aucun enregistrement trouvé</Text>
        </View>
      ) : (
        <FlatList
          data={logs}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />
          }
        />
      )}

      {selectedLog && (
        <TranscriptionBottomSheet
          isVisible={!!selectedLog}
          onClose={() => setSelectedLog(null)}
          audioUrl={selectedLog.audio_url}
          transcriptionSrt={selectedLog.content}
        />
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 20,
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  headerTitle: {
    fontFamily: Fonts.rounded,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  listContent: {
    padding: 20,
  },
  logItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  logIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F0F7FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  logInfo: {
    flex: 1,
  },
  logTitle: {
    fontSize: 15,
    fontWeight: '500',
    color: '#1C1C1E',
    marginBottom: 2,
    letterSpacing: -0.2,
  },
  logDate: {
    fontSize: 12,
    color: '#8E8E93',
  },
  emptyText: {
    marginTop: 16,
    fontSize: 16,
    color: '#999',
    textAlign: 'center',
  },
  waveformContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  waveBar: {
    width: 3,
    backgroundColor: '#007AFF',
    borderRadius: 2,
  },
});
