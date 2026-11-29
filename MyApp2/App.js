import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';

const API_URL = 'https://jsonplaceholder.typicode.com/users';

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
  error: 'red',
  spinner: '#2563eb',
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
  error: '#ff6b6b',
  spinner: '#ffffff',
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

export default function App() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const theme = isDark ? darkTheme : lightTheme;
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [favorites, setFavorites] = useState([]);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [filterBy, setFilterBy] = useState('city'); // 'city' or 'company'
  const [selectedFilter, setSelectedFilter] = useState(null); // null = All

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

  const clearFilters = () => {
    setSelectedFilter(null);
    setShowFavoritesOnly(false);
  };

  // Unique, sorted list of cities or companies for the filter buttons
  const filterOptions = useMemo(() => {
    const values = data.map((user) => getFilterValue(user, filterBy));
    return [...new Set(values)].sort((a, b) => a.localeCompare(b));
  }, [data, filterBy]);

  const query = search.trim().toLowerCase();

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

  const renderItem = ({ item }) => {
    const isFavorite = favorites.includes(item.id);
    const avatarColor = AVATAR_COLORS[item.id % AVATAR_COLORS.length];

    return (
      <View style={styles.card}>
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
      </View>
    );
  };

  const renderEmpty = () => {
    const hasSearch = search.trim() !== '';
    const hasFilters = selectedFilter !== null || showFavoritesOnly;

    let title = 'No users found';
    let message = 'There are no users to display.';

    if (hasSearch) {
      message = `No results for "${search}". Try a different keyword.`;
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
            onPress={() => setSearch('')}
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
            onPress={() => setSearch('')}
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
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.spinner} />
          <Text style={styles.text}>Loading...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
          <TouchableOpacity style={styles.button} onPress={() => fetchUsers()}>
            <Text style={styles.buttonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredData}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshing={refreshing}
          onRefresh={() => fetchUsers(true)}
          ListEmptyComponent={renderEmpty}
        />
      )}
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
  });