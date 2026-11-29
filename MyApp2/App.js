import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';

const API_URL = 'https://jsonplaceholder.typicode.com/users';
const FAVORITES_KEY = 'favorites';
const NOTES_KEY = 'notes';

const SORT_OPTIONS = [
  { key: 'default', label: 'Default' },
  { key: 'az', label: 'A–Z' },
  { key: 'za', label: 'Z–A' },
  { key: 'city', label: 'City' },
];

const AVATAR_COLORS = [
  '#2563eb',
  '#7c3aed',
  '#db2777',
  '#ea580c',
  '#16a34a',
  '#0891b2',
  '#ca8a04',
  '#dc2626',
];

const lightTheme = {
  background: '#f5f5f5',
  card: '#ffffff',
  title: '#111111',
  text: '#333333',
  mutedText: '#777777',
  inputBackground: '#ffffff',
  inputBorder: '#dddddd',
  placeholder: '#999999',
  button: '#2563eb',
  link: '#2563eb',
  heart: '#e11d48',
  overlay: 'rgba(0, 0, 0, 0.5)',
  divider: '#eeeeee',
  error: 'red',
  spinner: '#2563eb',
  skeleton: '#e2e2e2',
};

const darkTheme = {
  background: '#121212',
  card: '#1e1e1e',
  title: '#ffffff',
  text: '#e5e5e5',
  mutedText: '#aaaaaa',
  inputBackground: '#1e1e1e',
  inputBorder: '#333333',
  placeholder: '#888888',
  button: '#3b82f6',
  link: '#60a5fa',
  heart: '#fb7185',
  overlay: 'rgba(0, 0, 0, 0.7)',
  divider: '#333333',
  error: '#ff6b6b',
  spinner: '#ffffff',
  skeleton: '#333333',
};

// Gets initials from a name, e.g. "Leanne Graham" -> "LG", "Mrs. Dennis Schulist" -> "DS"
const getInitials = (name) => {
  const titles = ['mr', 'mrs', 'ms', 'dr', 'prof'];
  const parts = name
    .split(' ')
    .map((part) => part.replace('.', ''))
    .filter((part) => part && !titles.includes(part.toLowerCase()));

  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0][0].toUpperCase();

  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

// Gets the value of a user for the chosen filter type
const getFilterValue = (user, filterBy) =>
  filterBy === 'city' ? user.address.city : user.company.name;

// Formats a Date like "3:45:12 PM"
const formatTime = (date) =>
  date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });

// Grey placeholder cards with a pulsing animation, shown while the first load runs
function SkeletonList({ theme }) {
  const opacity = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.4,
          duration: 700,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  const bar = (width, height = 14, extra = {}) => ({
    width,
    height,
    borderRadius: 6,
    backgroundColor: theme.skeleton,
    ...extra,
  });

  return (
    <View style={{ paddingHorizontal: 16 }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Animated.View
          key={i}
          style={{
            opacity,
            backgroundColor: theme.card,
            padding: 12,
            borderRadius: 8,
            marginBottom: 10,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              marginBottom: 12,
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: theme.skeleton,
                marginRight: 12,
              }}
            />
            <View style={bar('55%', 18)} />
          </View>
          <View style={bar('40%', 14, { marginBottom: 8 })} />
          <View style={bar('75%', 14, { marginBottom: 8 })} />
          <View style={bar('60%', 14, { marginBottom: 8 })} />
          <View style={bar('50%', 14)} />
        </Animated.View>
      ))}
    </View>
  );
}

export default function App() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const theme = isDark ? darkTheme : lightTheme;
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null); // time of last successful load
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState(''); // search value after the user stops typing
  const [favorites, setFavorites] = useState([]);
  const [favoritesLoaded, setFavoritesLoaded] = useState(false); // true once saved favorites are read
  const [notes, setNotes] = useState({}); // { [userId]: 'note text' }
  const [notesLoaded, setNotesLoaded] = useState(false); // true once saved notes are read
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [filterBy, setFilterBy] = useState('city'); // 'city' or 'company'
  const [selectedFilter, setSelectedFilter] = useState(null); // null = All
  const [selectedUserId, setSelectedUserId] = useState(null); // user shown in the modal
  const [sortBy, setSortBy] = useState('default'); // 'default' | 'az' | 'za' | 'city'

  const fetchUsers = useCallback(async (isRefresh = false) => {
    try {
      setError(null);
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const response = await fetch(API_URL);

      if (!response.ok) {
        throw new Error('Request failed with status ' + response.status);
      }

      const json = await response.json();
      setData(json);
      setLastUpdated(new Date());
    } catch (err) {
      setError('Could not load data. Please check your connection and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  // Wait 300ms after the last keystroke before filtering the list
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Load saved favorites when the app opens
  useEffect(() => {
    const loadFavorites = async () => {
      try {
        const saved = await AsyncStorage.getItem(FAVORITES_KEY);
        if (saved) setFavorites(JSON.parse(saved));
      } catch (err) {
        // If loading fails, just start with no favorites
      } finally {
        setFavoritesLoaded(true);
      }
    };
    loadFavorites();
  }, []);

  // Save favorites every time they change
  useEffect(() => {
    if (!favoritesLoaded) return; // prevents the initial [] from overwriting saved data
    AsyncStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites)).catch(
      () => {}
    );
  }, [favorites, favoritesLoaded]);

  // Load saved notes when the app opens
  useEffect(() => {
    const loadNotes = async () => {
      try {
        const saved = await AsyncStorage.getItem(NOTES_KEY);
        if (saved) setNotes(JSON.parse(saved));
      } catch (err) {
        // If loading fails, just start with no notes
      } finally {
        setNotesLoaded(true);
      }
    };
    loadNotes();
  }, []);

  // Save notes every time they change
  useEffect(() => {
    if (!notesLoaded) return; // prevents the initial {} from overwriting saved data
    AsyncStorage.setItem(NOTES_KEY, JSON.stringify(notes)).catch(() => {});
  }, [notes, notesLoaded]);

  const openLink = async (url, failMessage) => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        Alert.alert('Not available', failMessage);
        return;
      }
      await Linking.openURL(url);
    } catch (err) {
      Alert.alert('Error', failMessage);
    }
  };

  const callPhone = (phone) => {
    // Keep only digits and "+" (removes spaces, dashes, parentheses, and extensions like "x56442")
    const cleaned = phone.split(/x/i)[0].replace(/[^\d+]/g, '');
    openLink(`tel:${cleaned}`, 'This device cannot make phone calls.');
  };

  const sendEmail = (email) => {
    openLink(`mailto:${email}`, 'No email app is available on this device.');
  };

  const openWebsite = (website) => {
    openLink(`https://${website}`, 'Cannot open this website.');
  };

  const openMap = (user) => {
    const { lat, lng } = user.address.geo;
    const label = encodeURIComponent(user.name);
    const url =
      Platform.OS === 'ios'
        ? `https://maps.apple.com/?ll=${lat},${lng}&q=${label}`
        : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
    openLink(url, 'Cannot open maps on this device.');
  };

  const shareUser = async (user) => {
    try {
      await Share.share({
        message: `${user.name}\nEmail: ${user.email}\nPhone: ${user.phone}\nCompany: ${user.company.name}`,
      });
    } catch (err) {
      Alert.alert('Error', 'Could not share this contact.');
    }
  };

  // Saves the note of a user; an empty note is removed completely
  const updateNote = (id, text) => {
    setNotes((current) => {
      const next = { ...current };
      if (text.trim() === '') delete next[id];
      else next[id] = text;
      return next;
    });
  };

  const toggleFavorite = (id) => {
    setFavorites((current) =>
      current.includes(id)
        ? current.filter((favId) => favId !== id)
        : [...current, id]
    );
  };

  const changeFilterBy = (type) => {
    setFilterBy(type);
    setSelectedFilter(null);
  };

  // Clears the search box and the filter right away (no 300ms wait)
  const clearSearch = () => {
    setSearch('');
    setDebouncedSearch('');
  };

  const clearFilters = () => {
    setSelectedFilter(null);
    setShowFavoritesOnly(false);
  };

  // Unique, sorted list of cities or companies for the filter buttons
  const filterOptions = useMemo(() => {
    const values = data.map((user) => getFilterValue(user, filterBy));
    return [...new Set(values)].sort((a, b) => a.localeCompare(b));
  }, [data, filterBy]);

  const query = debouncedSearch.trim().toLowerCase();

  const filteredData = data.filter((user) => {
    if (showFavoritesOnly && !favorites.includes(user.id)) return false;
    if (selectedFilter && getFilterValue(user, filterBy) !== selectedFilter) {
      return false;
    }
    if (!query) return true;

    const searchableText = [
      user.name,
      user.username,
      user.email,
      user.company.name,
    ]
      .join(' ')
      .toLowerCase();

    return searchableText.includes(query);
  });

  // Sort the filtered list based on the chosen sort option
  const sortedData = useMemo(() => {
    const list = [...filteredData];
    if (sortBy === 'az') {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'za') {
      list.sort((a, b) => b.name.localeCompare(a.name));
    } else if (sortBy === 'city') {
      list.sort(
        (a, b) =>
          a.address.city.localeCompare(b.address.city) ||
          a.name.localeCompare(b.name)
      );
    }
    return list;
  }, [filteredData, sortBy]);

  const selectedUser = data.find((user) => user.id === selectedUserId) || null;

  const renderItem = ({ item }) => {
    const isFavorite = favorites.includes(item.id);
    const avatarColor = AVATAR_COLORS[item.id % AVATAR_COLORS.length];

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.8}
        onPress={() => setSelectedUserId(item.id)}
      >
        <View style={styles.cardHeader}>
          <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
            <Text style={styles.avatarText}>{getInitials(item.name)}</Text>
          </View>

          <Text style={styles.name}>{item.name}</Text>

          <TouchableOpacity
            onPress={() => toggleFavorite(item.id)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Text style={[styles.heart, isFavorite && styles.heartActive]}>
              {isFavorite ? '♥' : '♡'}
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.text}>Username: {item.username}</Text>

        <Text style={styles.text}>
          Email:{' '}
          <Text style={styles.link} onPress={() => sendEmail(item.email)}>
            {item.email}
          </Text>
        </Text>

        <Text style={styles.text}>
          Phone:{' '}
          <Text style={styles.link} onPress={() => callPhone(item.phone)}>
            {item.phone}
          </Text>
        </Text>

        <Text style={styles.text}>City: {item.address.city}</Text>
        <Text style={styles.text}>Company: {item.company.name}</Text>

        {!!notes[item.id] && (
          <Text style={styles.notePreview} numberOfLines={1}>
            Note: {notes[item.id]}
          </Text>
        )}

        <Text style={styles.hint}>Tap card for full details</Text>
      </TouchableOpacity>
    );
  };

  const renderDetailRow = (label, value, onPress) => (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      {onPress ? (
        <Text style={[styles.detailValue, styles.link]} onPress={onPress}>
          {value}
        </Text>
      ) : (
        <Text style={styles.detailValue}>{value}</Text>
      )}
    </View>
  );

  const renderModal = () => {
    const user = selectedUser;
    const isFavorite = user ? favorites.includes(user.id) : false;
    const avatarColor = user
      ? AVATAR_COLORS[user.id % AVATAR_COLORS.length]
      : AVATAR_COLORS[0];

    return (
      <Modal
        visible={user !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedUserId(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {/* Tapping the dark area outside the card closes the modal */}
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setSelectedUserId(null)}
          />

          {user && (
            <View style={styles.modalCard}>
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <View style={styles.modalHeader}>
                  <View
                    style={[
                      styles.modalAvatar,
                      { backgroundColor: avatarColor },
                    ]}
                  >
                    <Text style={styles.modalAvatarText}>
                      {getInitials(user.name)}
                    </Text>
                  </View>
                  <Text style={styles.modalName}>{user.name}</Text>
                  <Text style={styles.modalUsername}>@{user.username}</Text>

                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={[
                        styles.favoriteButton,
                        isFavorite && styles.favoriteButtonActive,
                      ]}
                      onPress={() => toggleFavorite(user.id)}
                    >
                      <Text
                        style={[
                          styles.favoriteButtonText,
                          isFavorite && styles.favoriteButtonTextActive,
                        ]}
                      >
                        {isFavorite ? '♥ Favorited' : '♡ Add to favorites'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.favoriteButton, styles.shareButton]}
                      onPress={() => shareUser(user)}
                    >
                      <Text style={styles.favoriteButtonText}>Share</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <Text style={styles.sectionTitle}>Contact</Text>
                {renderDetailRow('Email', user.email, () =>
                  sendEmail(user.email)
                )}
                {renderDetailRow('Phone', user.phone, () =>
                  callPhone(user.phone)
                )}
                {renderDetailRow('Website', user.website, () =>
                  openWebsite(user.website)
                )}

                <Text style={styles.sectionTitle}>Address</Text>
                {renderDetailRow('Street', user.address.street)}
                {renderDetailRow('Suite', user.address.suite)}
                {renderDetailRow('City', user.address.city)}
                {renderDetailRow('Zipcode', user.address.zipcode)}
                {renderDetailRow('Location', 'Open in Maps', () =>
                  openMap(user)
                )}

                <Text style={styles.sectionTitle}>Company</Text>
                {renderDetailRow('Name', user.company.name)}
                {renderDetailRow('Catchphrase', user.company.catchPhrase)}
                {renderDetailRow('Business', user.company.bs)}

                <Text style={styles.sectionTitle}>Notes</Text>
                <TextInput
                  style={styles.noteInput}
                  placeholder="Add a note about this contact..."
                  placeholderTextColor={theme.placeholder}
                  multiline
                  value={notes[user.id] || ''}
                  onChangeText={(text) => updateNote(user.id, text)}
                />
              </ScrollView>

              <TouchableOpacity
                style={[styles.button, styles.closeButton]}
                onPress={() => setSelectedUserId(null)}
              >
                <Text style={styles.buttonText}>Close</Text>
              </TouchableOpacity>
            </View>
          )}
        </KeyboardAvoidingView>
      </Modal>
    );
  };

  const renderEmpty = () => {
    const hasSearch = debouncedSearch.trim() !== '';
    const hasFilters = selectedFilter !== null || showFavoritesOnly;

    let title = 'No users found';
    let message = 'There are no users to display.';

    if (hasSearch) {
      message = `No results for "${debouncedSearch.trim()}". Try a different keyword.`;
    } else if (showFavoritesOnly && !selectedFilter) {
      title = 'No favorites yet';
      message = 'Tap the heart on a user to add them to your favorites.';
    } else if (hasFilters) {
      message = 'No users match the selected filters.';
    }

    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyTitle}>{title}</Text>
        <Text style={styles.empty}>{message}</Text>
        {hasSearch && (
          <TouchableOpacity
            style={[styles.button, styles.emptyButton]}
            onPress={clearSearch}
          >
            <Text style={styles.buttonText}>Clear search</Text>
          </TouchableOpacity>
        )}
        {hasFilters && (
          <TouchableOpacity
            style={[styles.button, styles.emptyButton]}
            onPress={clearFilters}
          >
            <Text style={styles.buttonText}>Clear filters</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      <Text style={styles.title}>Users List</Text>

      {lastUpdated && (
        <Text style={styles.lastUpdated}>
          {refreshing ? 'Updating...' : `Last updated: ${formatTime(lastUpdated)}`}
        </Text>
      )}

      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search name, username, email, company..."
          placeholderTextColor={theme.placeholder}
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <TouchableOpacity
            style={styles.clearButton}
            onPress={clearSearch}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Text style={styles.clearText}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.filterRow}>
        <TouchableOpacity
          style={[
            styles.filterButton,
            showFavoritesOnly && styles.filterButtonActive,
          ]}
          onPress={() => setShowFavoritesOnly((prev) => !prev)}
        >
          <Text
            style={[
              styles.filterText,
              showFavoritesOnly && styles.filterTextActive,
            ]}
          >
            {showFavoritesOnly ? '♥' : '♡'} Favorites only ({favorites.length})
          </Text>
        </TouchableOpacity>
      </View>

      {!loading && !error && (
        <View style={styles.groupSection}>
          <View style={styles.groupRow}>
            <Text style={styles.groupLabel}>Filter by:</Text>
            {['city', 'company'].map((type) => (
              <TouchableOpacity
                key={type}
                style={[
                  styles.groupButton,
                  filterBy === type && styles.groupButtonActive,
                ]}
                onPress={() => changeFilterBy(type)}
              >
                <Text
                  style={[
                    styles.groupButtonText,
                    filterBy === type && styles.groupButtonTextActive,
                  ]}
                >
                  {type === 'city' ? 'City' : 'Company'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.sortRow}>
            <Text style={styles.groupLabel}>Sort by:</Text>
            {SORT_OPTIONS.map((option) => (
              <TouchableOpacity
                key={option.key}
                style={[
                  styles.groupButton,
                  styles.sortButton,
                  sortBy === option.key && styles.groupButtonActive,
                ]}
                onPress={() => setSortBy(option.key)}
              >
                <Text
                  style={[
                    styles.groupButtonText,
                    sortBy === option.key && styles.groupButtonTextActive,
                  ]}
                >
                  {option.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipScroll}
            contentContainerStyle={styles.chipContent}
          >
            <TouchableOpacity
              style={[styles.chip, selectedFilter === null && styles.chipActive]}
              onPress={() => setSelectedFilter(null)}
            >
              <Text
                style={[
                  styles.chipText,
                  selectedFilter === null && styles.chipTextActive,
                ]}
              >
                All
              </Text>
            </TouchableOpacity>

            {filterOptions.map((option) => {
              const isActive = selectedFilter === option;
              return (
                <TouchableOpacity
                  key={option}
                  style={[styles.chip, isActive && styles.chipActive]}
                  onPress={() => setSelectedFilter(isActive ? null : option)}
                >
                  <Text
                    style={[styles.chipText, isActive && styles.chipTextActive]}
                  >
                    {option}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {loading ? (
        <SkeletonList theme={theme} />
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
          <TouchableOpacity style={styles.button} onPress={() => fetchUsers()}>
            <Text style={styles.buttonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={sortedData}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshing={refreshing}
          onRefresh={() => fetchUsers(true)}
          ListEmptyComponent={renderEmpty}
        />
      )}

      {renderModal()}
    </SafeAreaView>
  );
}

const createStyles = (theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.background,
      paddingTop: 40,
    },
    title: {
      fontSize: 24,
      fontWeight: 'bold',
      textAlign: 'center',
      marginBottom: 12,
      color: theme.title,
    },
    lastUpdated: {
      textAlign: 'center',
      fontSize: 13,
      color: theme.mutedText,
      marginTop: -6,
      marginBottom: 12,
    },
    searchContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.inputBackground,
      marginHorizontal: 16,
      marginBottom: 12,
      paddingHorizontal: 12,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.inputBorder,
    },
    searchInput: {
      flex: 1,
      color: theme.text,
      paddingVertical: 10,
      fontSize: 16,
    },
    clearButton: {
      marginLeft: 8,
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: theme.mutedText,
      justifyContent: 'center',
      alignItems: 'center',
    },
    clearText: {
      color: '#ffffff',
      fontSize: 12,
      fontWeight: 'bold',
    },
    filterRow: {
      flexDirection: 'row',
      marginHorizontal: 16,
      marginBottom: 12,
    },
    filterButton: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      backgroundColor: theme.inputBackground,
    },
    filterButtonActive: {
      backgroundColor: theme.heart,
      borderColor: theme.heart,
    },
    filterText: {
      fontSize: 14,
      color: theme.text,
      fontWeight: '600',
    },
    filterTextActive: {
      color: '#ffffff',
    },
    groupSection: {
      marginBottom: 12,
    },
    groupRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginHorizontal: 16,
      marginBottom: 8,
    },
    sortRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      marginHorizontal: 16,
      marginBottom: 8,
    },
    sortButton: {
      marginBottom: 4,
    },
    groupLabel: {
      fontSize: 14,
      color: theme.mutedText,
      marginRight: 8,
    },
    groupButton: {
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      backgroundColor: theme.inputBackground,
      marginRight: 8,
    },
    groupButtonActive: {
      backgroundColor: theme.button,
      borderColor: theme.button,
    },
    groupButtonText: {
      fontSize: 14,
      fontWeight: '600',
      color: theme.text,
    },
    groupButtonTextActive: {
      color: '#ffffff',
    },
    chipScroll: {
      flexGrow: 0,
    },
    chipContent: {
      paddingHorizontal: 16,
    },
    chip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      backgroundColor: theme.inputBackground,
      marginRight: 8,
    },
    chipActive: {
      backgroundColor: theme.button,
      borderColor: theme.button,
    },
    chipText: {
      fontSize: 14,
      color: theme.text,
    },
    chipTextActive: {
      color: '#ffffff',
      fontWeight: '600',
    },
    center: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 16,
    },
    list: {
      paddingHorizontal: 16,
      paddingBottom: 16,
    },
    card: {
      backgroundColor: theme.card,
      padding: 12,
      borderRadius: 8,
      marginBottom: 10,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 8,
    },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: 22,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    avatarText: {
      color: '#ffffff',
      fontSize: 16,
      fontWeight: 'bold',
    },
    name: {
      flex: 1,
      fontSize: 18,
      fontWeight: 'bold',
      color: theme.title,
    },
    heart: {
      fontSize: 26,
      color: theme.mutedText,
      marginLeft: 8,
    },
    heartActive: {
      color: theme.heart,
    },
    text: {
      fontSize: 16,
      color: theme.text,
    },
    hint: {
      marginTop: 8,
      fontSize: 13,
      color: theme.mutedText,
    },
    link: {
      color: theme.link,
      textDecorationLine: 'underline',
    },
    error: {
      fontSize: 16,
      color: theme.error,
      textAlign: 'center',
      marginBottom: 12,
    },
    button: {
      backgroundColor: theme.button,
      paddingHorizontal: 20,
      paddingVertical: 10,
      borderRadius: 8,
    },
    buttonText: {
      color: '#ffffff',
      fontSize: 16,
      fontWeight: 'bold',
    },
    emptyContainer: {
      alignItems: 'center',
      marginTop: 40,
      paddingHorizontal: 16,
    },
    emptyTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      color: theme.title,
      marginBottom: 6,
    },
    empty: {
      textAlign: 'center',
      fontSize: 16,
      color: theme.mutedText,
      marginBottom: 16,
    },
    emptyButton: {
      marginBottom: 8,
    },

    // Modal styles
    modalOverlay: {
      flex: 1,
      backgroundColor: theme.overlay,
      justifyContent: 'flex-end',
    },
    modalBackdrop: {
      ...StyleSheet.absoluteFillObject,
    },
    modalCard: {
      backgroundColor: theme.card,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      padding: 20,
      maxHeight: '85%',
    },
    modalHeader: {
      alignItems: 'center',
      marginBottom: 8,
    },
    modalAvatar: {
      width: 72,
      height: 72,
      borderRadius: 36,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 10,
    },
    modalAvatarText: {
      color: '#ffffff',
      fontSize: 26,
      fontWeight: 'bold',
    },
    modalName: {
      fontSize: 22,
      fontWeight: 'bold',
      color: theme.title,
      textAlign: 'center',
    },
    modalUsername: {
      fontSize: 15,
      color: theme.mutedText,
      marginBottom: 12,
    },
    favoriteButton: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.heart,
    },
    actionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
    },
    shareButton: {
      marginLeft: 8,
    },
    favoriteButtonActive: {
      backgroundColor: theme.heart,
    },
    favoriteButtonText: {
      color: theme.heart,
      fontWeight: '600',
      fontSize: 14,
    },
    favoriteButtonTextActive: {
      color: '#ffffff',
    },
    sectionTitle: {
      fontSize: 14,
      fontWeight: 'bold',
      color: theme.mutedText,
      textTransform: 'uppercase',
      marginTop: 16,
      marginBottom: 4,
    },
    detailRow: {
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: theme.divider,
    },
    detailLabel: {
      fontSize: 13,
      color: theme.mutedText,
      marginBottom: 2,
    },
    detailValue: {
      fontSize: 16,
      color: theme.text,
    },
    noteInput: {
      borderWidth: 1,
      borderColor: theme.inputBorder,
      backgroundColor: theme.inputBackground,
      borderRadius: 8,
      padding: 10,
      minHeight: 80,
      fontSize: 16,
      color: theme.text,
      textAlignVertical: 'top',
      marginTop: 4,
    },
    notePreview: {
      marginTop: 6,
      fontSize: 14,
      fontStyle: 'italic',
      color: theme.mutedText,
    },
    closeButton: {
      marginTop: 16,
      alignItems: 'center',
    },
  });