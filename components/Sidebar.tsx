import React, { useEffect } from 'react';
import { View, Text, StyleSheet, Dimensions, TouchableOpacity, TouchableWithoutFeedback } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { Inbox, Folder, Trash2, ChevronRight, Mic } from 'lucide-react-native';
import { AnimatedSidebarIcon } from './AnimatedSidebarIcon';

const { width, height } = Dimensions.get('window');
const SIDEBAR_WIDTH = width * 0.8;

export type SectionType = 'notes' | 'projets' | 'trash' | 'historique_vocal';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  activeSection: SectionType;
  onSectionChange: (section: SectionType) => void;
  counts: {
    notes: number;
    projets: number;
    trash: number;
    historique_vocal: number;
  };
}

export const Sidebar = ({ isOpen, onClose, activeSection, onSectionChange, counts }: SidebarProps) => {
  const translateX = useSharedValue(-SIDEBAR_WIDTH);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (isOpen) {
      translateX.value = withTiming(0, { duration: 250, easing: Easing.out(Easing.quad) });
      opacity.value = withTiming(1, { duration: 250 });
    } else {
      translateX.value = withTiming(-SIDEBAR_WIDTH, { duration: 250, easing: Easing.out(Easing.quad) });
      opacity.value = withTiming(0, { duration: 250 });
    }
  }, [isOpen]);

  const backdropStyle = useAnimatedStyle(() => {
    return {
      opacity: opacity.value,
      pointerEvents: isOpen ? 'auto' : 'none',
    };
  });

  const sidebarStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateX: translateX.value }],
    };
  });

  return (
    <View style={styles.container} pointerEvents={isOpen ? 'auto' : 'none'}>
      {/* Backdrop */}
      <TouchableWithoutFeedback onPress={onClose}>
        <Animated.View style={[styles.backdrop, backdropStyle]} />
      </TouchableWithoutFeedback>

      {/* Sidebar Panel */}
      <Animated.View style={[styles.sidebar, sidebarStyle]}>
        
        {/* Top Header matching index.tsx exactly */}
        <View style={styles.header}>
          <TouchableOpacity 
            style={styles.navButton}
            onPress={onClose}
            activeOpacity={0.7}
          >
            <AnimatedSidebarIcon isOpen={isOpen} />
          </TouchableOpacity>
        </View>

        {/* Content */}
        <View style={styles.content}>
          <Text style={styles.sectionTitle}>Dossiers</Text>

          {/* List Items */}
          <TouchableOpacity 
            style={[styles.listItem, activeSection === 'notes' && styles.listItemSelected]}
            onPress={() => onSectionChange('notes')}
          >
            <View style={styles.itemLeft}>
              <Inbox size={20} color={activeSection === 'notes' ? "#FFFFFF" : "#8E8E93"} strokeWidth={2} />
              <Text style={activeSection === 'notes' ? styles.itemTextSelected : styles.itemText}>Toutes les notes</Text>
            </View>
            <View style={styles.itemRight}>
              <Text style={styles.badgeText}>{counts?.notes || 0}</Text>
              <ChevronRight size={18} color="#8E8E93" />
            </View>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.listItem, activeSection === 'historique_vocal' && styles.listItemSelected]}
            onPress={() => onSectionChange('historique_vocal')}
          >
            <View style={styles.itemLeft}>
              <Mic size={20} color={activeSection === 'historique_vocal' ? "#FFFFFF" : "#8E8E93"} strokeWidth={2} />
              <Text style={activeSection === 'historique_vocal' ? styles.itemTextSelected : styles.itemText}>Historique vocal</Text>
            </View>
            <View style={styles.itemRight}>
              <Text style={styles.badgeText}>{counts?.historique_vocal || 0}</Text>
              <ChevronRight size={18} color="#8E8E93" />
            </View>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.listItem, activeSection === 'projets' && styles.listItemSelected]}
            onPress={() => onSectionChange('projets')}
          >
            <View style={styles.itemLeft}>
              <Folder size={20} color={activeSection === 'projets' ? "#FFFFFF" : "#8E8E93"} strokeWidth={2} />
              <Text style={activeSection === 'projets' ? styles.itemTextSelected : styles.itemText}>Tous les projets</Text>
            </View>
            <View style={styles.itemRight}>
              <Text style={styles.badgeText}>{counts?.projets || 0}</Text>
              <ChevronRight size={18} color="#8E8E93" />
            </View>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.listItem, activeSection === 'trash' && styles.listItemSelected]}
            onPress={() => onSectionChange('trash')}
          >
            <View style={styles.itemLeft}>
              <Trash2 size={20} color={activeSection === 'trash' ? "#FFFFFF" : "#8E8E93"} strokeWidth={2} />
              <Text style={activeSection === 'trash' ? styles.itemTextSelected : styles.itemText}>Supprimé récemment</Text>
            </View>
            <View style={styles.itemRight}>
              <Text style={styles.badgeText}>{counts?.trash || 0}</Text>
              <ChevronRight size={18} color="#8E8E93" />
            </View>
          </TouchableOpacity>

        </View>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  sidebar: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: SIDEBAR_WIDTH,
    backgroundColor: '#1E1E1E',
    borderTopRightRadius: 30,
    borderBottomRightRadius: 30,
    paddingTop: 56, // Account for safe area roughly or match index.tsx top spacing
    shadowColor: '#000',
    shadowOffset: { width: 5, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 20,
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  navButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1C1C1E',
    borderWidth: 1,
    borderColor: '#333336',
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#8E8E93',
    marginBottom: 16,
    textTransform: 'none',
    letterSpacing: 0.5,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 4,
  },
  listItemSelected: {
    backgroundColor: '#333333',
  },
  itemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  itemText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#EBEBF5',
    marginLeft: 12,
  },
  itemTextSelected: {
    fontSize: 16,
    fontWeight: '500',
    color: '#FFFFFF',
    marginLeft: 12,
  },
  itemRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  badgeText: {
    fontSize: 15,
    color: '#8E8E93',
    marginRight: 6,
  },
});
