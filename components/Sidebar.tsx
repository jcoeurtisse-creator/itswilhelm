import React, { useEffect } from 'react';
import { View, Text, StyleSheet, Dimensions, TouchableOpacity, TouchableWithoutFeedback } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { Inbox, Folder, Trash2, ChevronRight, Mic, Briefcase, HardHat } from 'lucide-react-native';
import { AnimatedSidebarIcon } from './AnimatedSidebarIcon';
import { useTheme } from '@/lib/ThemeContext';

const { width } = Dimensions.get('window');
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
  const { theme, themeMode, toggleTheme } = useTheme();
  const isChantier = themeMode === 'chantier';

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

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    pointerEvents: isOpen ? 'auto' : 'none',
  }));

  const sidebarStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const navItems = [
    { section: 'notes' as SectionType,           label: 'Toutes les notes',   Icon: Inbox,   count: counts?.notes },
    { section: 'historique_vocal' as SectionType, label: 'Historique vocal',   Icon: Mic,     count: counts?.historique_vocal },
    { section: 'projets' as SectionType,          label: 'Tous les projets',   Icon: Folder,  count: counts?.projets },
    { section: 'trash' as SectionType,            label: 'Supprimé récemment', Icon: Trash2,  count: counts?.trash },
  ];

  return (
    <View style={styles.container} pointerEvents={isOpen ? 'auto' : 'none'}>
      {/* Backdrop */}
      <TouchableWithoutFeedback onPress={onClose}>
        <Animated.View style={[styles.backdrop, backdropStyle]} />
      </TouchableWithoutFeedback>

      {/* Sidebar Panel */}
      <Animated.View style={[styles.sidebar, sidebarStyle, { backgroundColor: theme.sidebarBg }]}>

        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={[styles.navButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
            onPress={onClose}
            activeOpacity={0.7}
          >
            <AnimatedSidebarIcon isOpen={isOpen} />
          </TouchableOpacity>
        </View>

        {/* Nav Items */}
        <View style={styles.content}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>Dossiers</Text>

          {navItems.map(({ section, label, Icon, count }) => {
            const active = activeSection === section;
            return (
              <TouchableOpacity
                key={section}
                style={[styles.listItem, active && { backgroundColor: theme.sidebarSelected }]}
                onPress={() => onSectionChange(section)}
              >
                <View style={styles.itemLeft}>
                  <Icon size={20} color={active ? theme.text : theme.textSecondary} strokeWidth={2} />
                  <Text style={[styles.itemText, { color: active ? theme.text : theme.textSecondary }]}>
                    {label}
                  </Text>
                </View>
                <View style={styles.itemRight}>
                  <Text style={[styles.badgeText, { color: theme.textSecondary }]}>{count || 0}</Text>
                  <ChevronRight size={18} color={theme.textSecondary} />
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Footer — Toggle Bureau / Chantier */}
        <View style={[styles.footer, { borderTopColor: theme.border }]}>
          <TouchableOpacity
            style={[styles.toggleBtn, { backgroundColor: isChantier ? '#FFF3CD' : '#1C2A3A' }]}
            activeOpacity={0.8}
            onPress={toggleTheme}
          >
            {isChantier
              ? <Briefcase size={20} color="#8B6914" strokeWidth={2} />
              : <HardHat size={20} color="#F5A623" strokeWidth={2} />
            }
            <View style={styles.toggleTextBlock}>
              <Text style={[styles.toggleLabel, { color: isChantier ? '#8B6914' : '#F5A623' }]}>
                {isChantier ? 'Passer en mode Bureau' : 'Passer en mode Chantier'}
              </Text>
              <Text style={[styles.toggleSub, { color: isChantier ? '#A0845C' : '#9BAFC0' }]}>
                {isChantier ? 'Interface sombre · Intérieur' : 'Interface claire · Terrain'}
              </Text>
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
    borderTopRightRadius: 30,
    borderBottomRightRadius: 30,
    paddingTop: 56,
    shadowColor: '#000',
    shadowOffset: { width: 5, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 20,
    flexDirection: 'column',
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  navButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    paddingHorizontal: 16,
    flex: 1,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 16,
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
  itemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  itemText: {
    fontSize: 16,
    fontWeight: '500',
    marginLeft: 12,
  },
  itemRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  badgeText: {
    fontSize: 15,
    marginRight: 6,
  },
  footer: {
    padding: 16,
    borderTopWidth: 1,
  },
  toggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    gap: 12,
  },
  toggleTextBlock: {
    flex: 1,
  },
  toggleLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  toggleSub: {
    fontSize: 12,
    fontWeight: '400',
    marginTop: 2,
  },
});
