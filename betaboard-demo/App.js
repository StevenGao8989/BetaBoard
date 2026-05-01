import { StatusBar } from 'expo-status-bar';
import * as Device from 'expo-device';
import * as FileSystem from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Video, ResizeMode } from 'expo-av';
import {
  ActivityIndicator,
  Dimensions,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const palette = {
  bg: '#F4F0E8',
  ink: '#1B1A18',
  stone: '#6A625B',
  chalk: '#FFFDF8',
  lime: '#D4FF5F',
  moss: '#1F7A5B',
  clay: '#E7683C',
  gold: '#E5B93B',
  slate: '#2A3442',
  xhsRed: '#FF2442'
};

const V_GRADES = ['V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8', 'V9', 'V10'];

const HOME_GYM_CAROUSEL_MS = 4500;

/** 首页岩馆封面占位图（按馆 id 固定种子，刷新不变） */
function gymCoverUri(gymId) {
  const seed = String(gymId).replace(/[^a-zA-Z0-9]/g, '').slice(-20) || 'betaboard';
  return `https://picsum.photos/seed/${seed}/800/480`;
}

/** 无 playbackUrl 时的占位演示地址（与后端 data.js 一致） */
const COMMUNITY_FALLBACK_VIDEO =
  'https://storage.googleapis.com/exoplayer-test-media-1/mp4/sample_small_mp4.mp4';

const navItems = [
  { key: 'home', label: '首页', icon: '⬒' },
  { key: 'community', label: '社区', icon: '◉' },
  { key: 'upload', label: '发布', icon: '＋' },
  { key: 'messages', label: '消息', icon: '✉' },
  { key: 'me', label: '我的', icon: '◎' }
];

const wallDots = [
  { top: 18, left: 12, size: 44, color: '#E7683C', rotate: '-12deg' },
  { top: 88, right: 26, size: 28, color: '#D4FF5F', rotate: '14deg' },
  { top: 162, left: 36, size: 22, color: '#1F7A5B', rotate: '28deg' },
  { top: 236, right: 54, size: 38, color: '#E5B93B', rotate: '-18deg' }
];

/** 真机访问本机 backend 时使用；换 Wi‑Fi 后若连不上请改成新的局域网 IP */
const DEV_LAN_HOST = '10.255.249.140';
const API_PORT = 4000;
const DEV_LAN_API_BASE = `http://${DEV_LAN_HOST}:${API_PORT}`;

function getApiBaseUrl() {
  if (Platform.OS === 'web') {
    return `http://localhost:${API_PORT}`;
  }

  const onPhysicalDevice = Device.isDevice;

  if (Platform.OS === 'android') {
    return onPhysicalDevice ? DEV_LAN_API_BASE : `http://10.0.2.2:${API_PORT}`;
  }

  if (Platform.OS === 'ios') {
    return onPhysicalDevice ? DEV_LAN_API_BASE : `http://localhost:${API_PORT}`;
  }

  return `http://localhost:${API_PORT}`;
}

const API_BASE_URL = getApiBaseUrl();

async function uploadVideoToSignedUrl(sign, localUri) {
  const url = sign.uploadUrl || `${API_BASE_URL}${sign.uploadPath}`;
  const result = await FileSystem.uploadAsync(url, localUri, {
    httpMethod: sign.method || 'PUT',
    headers: sign.headers || {}
  });

  if (result.status < 200 || result.status >= 300) {
    throw new Error(`存储上传失败 (${result.status})`);
  }

  if (sign.provider === 'oss') {
    await apiPost('/api/uploads/complete', {
      uploadSessionId: sign.uploadSessionId
    });
  }
}

async function apiGet(path) {
  const response = await fetch(`${API_BASE_URL}${path}`);

  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }

  return response.json();
}

async function apiPost(path, body) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }

  return response.json();
}

function buildQuery(params) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  });

  const query = search.toString();
  return query ? `?${query}` : '';
}

export default function App() {
  const [screen, setScreen] = useState('home');
  const [reloadKey, setReloadKey] = useState(0);
  const [bootState, setBootState] = useState({
    loading: true,
    error: '',
    home: null,
    routes: [],
    gyms: [],
    me: null
  });
  const [selectedRouteId, setSelectedRouteId] = useState('');
  const [uploadGymId, setUploadGymId] = useState('');
  const [publishTitle, setPublishTitle] = useState('');
  const [publishGrade, setPublishGrade] = useState('');
  const [communityFeed, setCommunityFeed] = useState([]);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityError, setCommunityError] = useState('');
  const [communityGymFilter, setCommunityGymFilter] = useState('');
  const [communityGradeFilter, setCommunityGradeFilter] = useState('');
  const [communityTick, setCommunityTick] = useState(0);
  const [communityVideoId, setCommunityVideoId] = useState(null);
  const [videoPayload, setVideoPayload] = useState(null);
  const [assetUploadPhase, setAssetUploadPhase] = useState('idle');
  const [assetUploadError, setAssetUploadError] = useState('');
  const [videosByRoute, setVideosByRoute] = useState({});
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [uploadSubmitting, setUploadSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    if (screen !== 'community') {
      setCommunityVideoId(null);
    }
  }, [screen]);

  useEffect(() => {
    let active = true;

    async function loadBootstrap() {
      try {
        setBootState(current => ({ ...current, loading: true, error: '' }));
        const [home, routes, me, gyms] = await Promise.all([
          apiGet('/api/home'),
          apiGet('/api/routes'),
          apiGet('/api/me'),
          apiGet('/api/gyms')
        ]);

        if (!active) {
          return;
        }

        setBootState({
          loading: false,
          error: '',
          home,
          routes,
          gyms,
          me
        });
        const firstRouteId = routes[0]?.id || '';
        setSelectedRouteId(firstRouteId);
        setUploadGymId(routes[0]?.gymId || gyms[0]?.id || '');
      } catch (error) {
        if (!active) {
          return;
        }

        setBootState({
          loading: false,
          error: '无法连接本地 API。请先启动 backend 服务。',
          home: null,
          routes: [],
          gyms: [],
          me: null
        });
      }
    }

    loadBootstrap();

    return () => {
      active = false;
    };
  }, [reloadKey]);

  useEffect(() => {
    if (!uploadGymId || !bootState.routes.length) {
      return;
    }

    const inGym = bootState.routes.filter(route => route.gymId === uploadGymId);
    if (!inGym.length) {
      return;
    }

    setSelectedRouteId(current => {
      if (inGym.some(route => route.id === current)) {
        return current;
      }

      return inGym[0].id;
    });
  }, [uploadGymId, bootState.routes]);

  useEffect(() => {
    let active = true;

    async function loadCommunity() {
      if (screen !== 'community') {
        return;
      }

      try {
        setCommunityLoading(true);
        setCommunityError('');
        const query = buildQuery({
          gymId: communityGymFilter,
          grade: communityGradeFilter
        });
        const feed = await apiGet(`/api/community/videos${query}`);
        if (!active) {
          return;
        }

        setCommunityFeed(feed);
      } catch (error) {
        if (!active) {
          return;
        }

        setCommunityError('社区内容加载失败。');
      } finally {
        if (active) {
          setCommunityLoading(false);
        }
      }
    }

    loadCommunity();

    return () => {
      active = false;
    };
  }, [screen, communityGymFilter, communityGradeFilter, communityTick]);

  useEffect(() => {
    let active = true;

    async function loadRouteDetail(routeId) {
      if (!routeId) {
        return;
      }

      if (videosByRoute[routeId]) {
        return;
      }

      try {
        setDetailLoading(true);
        setDetailError('');
        const videos = await apiGet(`/api/routes/${routeId}/videos`);

        if (!active) {
          return;
        }

        setVideosByRoute(current => ({ ...current, [routeId]: videos }));
      } catch (error) {
        if (!active) {
          return;
        }

        setDetailError('线路详情加载失败，请确认 backend 正在运行。');
      } finally {
        if (active) {
          setDetailLoading(false);
        }
      }
    }

    loadRouteDetail(selectedRouteId);

    return () => {
      active = false;
    };
  }, [selectedRouteId, videosByRoute]);

  const selectedRoute = bootState.routes.find(route => route.id === selectedRouteId) || null;
  const selectedVideos = selectedRoute ? videosByRoute[selectedRoute.id] || [] : [];

  const goRoute = route => {
    setSelectedRouteId(route.id);
    setScreen('route');
  };

  const reloadSelectedRoute = () => {
    if (!selectedRouteId) {
      return;
    }

    setVideosByRoute(current => {
      const next = { ...current };
      delete next[selectedRouteId];
      return next;
    });
  };

  const openUpload = () => {
    const route = bootState.routes.find(item => item.id === selectedRouteId);
    if (route) {
      setUploadGymId(route.gymId);
      setPublishGrade(route.grade);
    } else if (bootState.gyms[0]) {
      setUploadGymId(bootState.gyms[0].id);
      setPublishGrade('');
    }

    setScreen('upload');
  };

  const pickAndUploadVideo = async () => {
    setAssetUploadPhase('idle');
    setAssetUploadError('');
    setVideoPayload(null);

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setAssetUploadError('需要相册权限才能选择视频。');
        setAssetUploadPhase('error');
        return;
      }

      const pickerResult = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Videos,
        allowsEditing: false,
        quality: 1,
        videoMaxDuration: 600
      });

      if (pickerResult.canceled || !pickerResult.assets?.length) {
        setAssetUploadPhase('idle');
        return;
      }

      const asset = pickerResult.assets[0];
      const filename = asset.fileName || `clip-${Date.now()}.mp4`;
      const contentType = asset.mimeType || 'video/mp4';

      setAssetUploadPhase('signing');
      const sign = await apiPost('/api/uploads/oss-sign', {
        filename,
        contentType
      });

      setAssetUploadPhase('uploading');
      await uploadVideoToSignedUrl(sign, asset.uri);

      const durationMs =
        typeof asset.duration === 'number'
          ? asset.duration * 1000
          : typeof asset.durationMillis === 'number'
            ? asset.durationMillis
            : 0;

      setVideoPayload({
        uploadSessionId: sign.uploadSessionId,
        storageKey: sign.storageKey,
        durationMs,
        label: filename,
        provider: sign.provider
      });
      setAssetUploadPhase('done');
    } catch (error) {
      setAssetUploadError(error.message || '选择或上传失败');
      setAssetUploadPhase('error');
      setVideoPayload(null);
    }
  };

  const clearVideoPayload = () => {
    setVideoPayload(null);
    setAssetUploadPhase('idle');
    setAssetUploadError('');
  };

  const submitPublish = async () => {
    if (!uploadGymId) {
      setUploadError('请先选择岩馆。');
      return;
    }

    if (!videoPayload) {
      setUploadError('请先从相册选择视频并等待上传到存储完成。');
      return;
    }

    if (!publishGrade) {
      setUploadError('请先选择难度 V1–V10。');
      return;
    }

    const routesInUploadGym = bootState.routes.filter(r => r.gymId === uploadGymId);
    const matchedRoute = routesInUploadGym.find(r => r.grade === publishGrade);

    try {
      setUploadSubmitting(true);
      setUploadError('');

      const basePayload = {
        gymId: uploadGymId,
        uploadType: 'beta',
        title: publishTitle.trim() || undefined,
        shareToCommunity: false,
        uploadSessionId: videoPayload.uploadSessionId,
        storageKey: videoPayload.storageKey,
        durationMs: videoPayload.durationMs
      };

      if (matchedRoute) {
        await apiPost('/api/uploads/publish', {
          ...basePayload,
          routeId: matchedRoute.id,
          routeVersionId: matchedRoute.versionId
        });
      } else {
        await apiPost('/api/uploads/publish', {
          ...basePayload,
          grade: publishGrade
        });
      }

      reloadSelectedRoute();
      setCommunityTick(value => value + 1);
      setPublishTitle('');
      setPublishGrade('');
      clearVideoPayload();

      setScreen('community');
    } catch (error) {
      setUploadError('发布失败，请确认 backend 已启动且已完成视频上传。');
    } finally {
      setUploadSubmitting(false);
    }
  };

  if (bootState.loading) {
    return (
      <SafeAreaView style={styles.shell}>
        <StatusBar style="dark" />
        <CenteredState title="正在连接 BetaBoard API" copy={`请求 ${API_BASE_URL}`} loading />
      </SafeAreaView>
    );
  }

  if (bootState.error) {
    return (
      <SafeAreaView style={styles.shell}>
        <StatusBar style="dark" />
        <CenteredState
          title="数据未连通"
          copy={bootState.error}
          actionLabel="重试"
          onPress={() => {
            setBootState(current => ({ ...current, loading: true }));
            setSelectedRouteId('');
            setVideosByRoute({});
            setReloadKey(current => current + 1);
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.shell}>
      <StatusBar style="dark" />
      <View style={styles.backgroundLayer}>
        {wallDots.map((dot, index) => (
          <View
            key={index}
            style={[
              styles.wallDot,
              {
                top: dot.top,
                left: dot.left,
                right: dot.right,
                width: dot.size,
                height: dot.size,
                backgroundColor: dot.color,
                transform: [{ rotate: dot.rotate }]
              }
            ]}
          />
        ))}
      </View>

      {screen !== 'upload' && screen !== 'community' && screen !== 'messages' ? (
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>BetaBoard</Text>
            <Text style={styles.headerMeta}>Real gyms, real routes, community beta</Text>
          </View>
          <TouchableOpacity style={styles.scanButton} onPress={openUpload}>
            <Text style={styles.scanIcon}>⟡</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentInner}
        showsVerticalScrollIndicator={false}
      >
        {screen === 'home' && (
          <HomeScreen
            home={bootState.home}
            routes={bootState.routes}
            gyms={bootState.gyms}
            onOpenRoute={goRoute}
          />
        )}
        {screen === 'messages' && <MessagesScreen />}
        {screen === 'route' && selectedRoute && (
          <RouteScreen
            route={selectedRoute}
            videos={selectedVideos}
            detailLoading={detailLoading}
            detailError={detailError}
            onReload={reloadSelectedRoute}
            onUpload={openUpload}
          />
        )}
        {screen === 'upload' && (
          <UploadScreen
            gyms={bootState.gyms}
            uploadGymId={uploadGymId}
            setUploadGymId={setUploadGymId}
            publishGrade={publishGrade}
            setPublishGrade={setPublishGrade}
            publishTitle={publishTitle}
            setPublishTitle={setPublishTitle}
            uploadSubmitting={uploadSubmitting}
            uploadError={uploadError}
            videoPayload={videoPayload}
            assetUploadPhase={assetUploadPhase}
            assetUploadError={assetUploadError}
            onPickVideo={pickAndUploadVideo}
            onClearVideo={clearVideoPayload}
            onPublish={submitPublish}
          />
        )}
        {screen === 'community' && communityVideoId ? (
          <CommunityVideoDetailScreen
            videoId={communityVideoId}
            onBack={() => {
              setCommunityVideoId(null);
              setCommunityTick(value => value + 1);
            }}
          />
        ) : null}
        {screen === 'community' && !communityVideoId ? (
          <CommunityScreen
            gyms={bootState.gyms}
            feed={communityFeed}
            loading={communityLoading}
            error={communityError}
            gymFilter={communityGymFilter}
            setGymFilter={setCommunityGymFilter}
            gradeFilter={communityGradeFilter}
            setGradeFilter={setCommunityGradeFilter}
            onOpenVideo={id => setCommunityVideoId(id)}
            onReloadFeed={() => setCommunityTick(value => value + 1)}
          />
        ) : null}
        {screen === 'me' && bootState.me && <MeScreen me={bootState.me} />}
      </ScrollView>

      <View style={styles.tabBar}>
        {navItems.map(item => {
          const tabActive =
            screen === item.key || (screen === 'route' && item.key === 'home');
          return (
          <TouchableOpacity
            key={item.key}
            style={[styles.tabItem, tabActive && styles.tabItemActive]}
            onPress={() => {
              if (item.key === 'upload') {
                openUpload();
                return;
              }

              setScreen(item.key);
            }}
          >
            <Text style={[styles.tabIcon, tabActive && styles.tabIconActive]}>
              {item.icon}
            </Text>
            <Text style={[styles.tabLabel, tabActive && styles.tabLabelActive]}>
              {item.label}
            </Text>
          </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

function HomeScreen({ home, routes, gyms = [], onOpenRoute }) {
  const slideWidth = useMemo(() => Dimensions.get('window').width - 40, []);
  const gymList = gyms.length ? gyms : [];
  const carouselRef = useRef(null);
  const [carouselIdx, setCarouselIdx] = useState(0);

  useEffect(() => {
    if (gymList.length <= 1) {
      return;
    }
    const timer = setInterval(() => {
      setCarouselIdx(prev => {
        const next = (prev + 1) % gymList.length;
        carouselRef.current?.scrollTo({ x: next * slideWidth, animated: true });
        return next;
      });
    }, HOME_GYM_CAROUSEL_MS);
    return () => clearInterval(timer);
  }, [gymList.length, slideWidth]);

  return (
    <View>
      <View style={styles.gymCarouselSection}>
        {gymList.length === 0 ? (
          <Text style={styles.gymCarouselEmpty}>暂无岩馆数据</Text>
        ) : (
          <>
            <ScrollView
              ref={carouselRef}
              horizontal
              pagingEnabled
              nestedScrollEnabled
              showsHorizontalScrollIndicator={false}
              decelerationRate="fast"
              onMomentumScrollEnd={e => {
                const x = e.nativeEvent.contentOffset.x;
                const idx = Math.round(x / slideWidth);
                setCarouselIdx(Math.min(gymList.length - 1, Math.max(0, idx)));
              }}
            >
              {gymList.map(gym => (
                <View key={gym.id} style={[styles.gymCarouselSlide, { width: slideWidth }]}>
                  <View style={styles.gymCarouselCard}>
                    <Image
                      source={{ uri: gymCoverUri(gym.id) }}
                      style={styles.gymCarouselCover}
                      resizeMode="cover"
                    />
                    <Text style={styles.gymCarouselName} numberOfLines={2}>
                      {gym.name}
                    </Text>
                  </View>
                </View>
              ))}
            </ScrollView>
            <View style={styles.gymCarouselDots}>
              {gymList.map((g, i) => (
                <View
                  key={g.id}
                  style={[styles.gymCarouselDot, i === carouselIdx && styles.gymCarouselDotOn]}
                />
              ))}
            </View>
          </>
        )}
      </View>

      <SectionHeader title="训练基地" action={`${home?.nearestGym?.distanceKm ?? '--'} km`} />
      <View style={styles.gymBand}>
        <View>
          <Text style={styles.gymName}>{home?.nearestGym?.name || '未配置岩馆'}</Text>
          <Text style={styles.mutedText}>
            {home?.nearestGym?.activeRoutes ?? 0} 条在线线路 · {home?.nearestGym?.officialBetaRoutes ?? 0}{' '}
            条已建立官方 Beta
          </Text>
        </View>
        <View style={styles.liveBadge}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>{home?.nearestGym?.status === 'open' ? '开放' : '关闭'}</Text>
        </View>
      </View>

      <SectionHeader title="热门线路" action="按复爬热度" />
      {routes.map(route => (
        <TouchableOpacity key={route.id} style={styles.routeCard} onPress={() => onOpenRoute(route)}>
          <View style={[styles.routeStripe, { backgroundColor: route.color }]} />
          <View style={styles.routeCardBody}>
            <View style={styles.routeCardTop}>
              <View>
                <Text style={styles.routeName}>{route.name}</Text>
                <Text style={styles.mutedText}>
                  {route.gym} · {route.wall}
                </Text>
              </View>
              <View style={styles.gradePill}>
                <Text style={styles.gradeText}>{route.grade}</Text>
              </View>
            </View>

            <View style={styles.routeMetaRow}>
              <MetaToken text={route.angle} />
              <MetaToken text={route.holdTone} />
              <MetaToken text={`完攀 ${route.finishRate}`} />
            </View>
          </View>
        </TouchableOpacity>
      ))}

      <SectionHeader title="精选 Beta" action="本周" />
      <View style={styles.accentCard}>
        <Text style={styles.reviewPreviewTitle}>{home?.recommendedReview?.title}</Text>
        <Text style={styles.mutedText}>{home?.recommendedReview?.subtitle}</Text>
      </View>
    </View>
  );
}

function RouteScreen({ route, videos, detailLoading, detailError, onReload, onUpload }) {
  return (
    <View>
      <View style={styles.routeHero}>
        <View style={styles.routeHeroTop}>
          <View style={[styles.routeMarker, { backgroundColor: route.color }]} />
          <Text style={styles.routeHeroGrade}>{route.grade}</Text>
        </View>
        <Text style={styles.routeHeroTitle}>{route.name}</Text>
        <Text style={styles.routeHeroMeta}>
          {route.gym} · {route.wall} · {route.angle}
        </Text>
        <View style={styles.tagWrap}>
          {route.tags.map(tag => (
            <Text key={tag} style={styles.tag}>
              {tag}
            </Text>
          ))}
        </View>

        <View style={styles.routeHeroFooter}>
          <Text style={styles.routeHeroFooterText}>官方线路色：{route.holdTone}</Text>
          <Text style={styles.routeHeroFooterText}>完攀率：{route.finishRate}</Text>
        </View>
      </View>

      <View style={styles.metricGrid}>
        <Metric label="Beta" value={route.betaCount} />
        <Metric label="完攀率" value={route.finishRate} />
        <Metric label="参考 Beta" value={route.aiComparable ? '有' : '—'} />
      </View>

      <TouchableOpacity style={styles.routeUploadCta} onPress={onUpload}>
        <Text style={styles.primaryActionText}>上传 Beta 视频</Text>
      </TouchableOpacity>

      <SectionHeader title="Beta 视频流" action={route.officialBeta} />
      {detailLoading && videos.length === 0 ? (
        <InlineLoading label="正在加载标准 Beta 与视频流" />
      ) : detailError && videos.length === 0 ? (
        <InlineError label={detailError} onPress={onReload} />
      ) : (
        videos.map(video => (
          <View key={video.id} style={styles.videoCard}>
            <View style={styles.videoThumb}>
              <View style={styles.thumbHoldOne} />
              <View style={styles.thumbHoldTwo} />
              <Text style={styles.playIcon}>▶</Text>
            </View>
            <View style={styles.videoBody}>
              <Text style={styles.videoTitle}>{video.title}</Text>
              <Text style={styles.mutedText}>
                {video.author} · {video.duration} · {video.style} · {video.heightBand}
              </Text>
              <View style={styles.tagWrap}>
                {video.official && <Text style={styles.miniBadge}>官方推荐</Text>}
                {video.aiSource && <Text style={styles.miniBadgeAlt}>可作爬法参考</Text>}
              </View>
            </View>
          </View>
        ))
      )}
    </View>
  );
}

/** 从完整馆名拆出品牌与分店，用于折叠分组 */
function deriveBrandBranch(gym) {
  const full = gym.name || '';
  const m = full.match(/^(.+?)（([^）]+)）\s*$/);
  if (m) {
    return { brand: m[1].trim(), branch: m[2].trim() };
  }
  return { brand: full.trim(), branch: null };
}

function groupGymsByBrand(gymsList) {
  const map = new Map();
  for (const g of gymsList) {
    const { brand } = deriveBrandBranch(g);
    if (!map.has(brand)) {
      map.set(brand, []);
    }
    map.get(brand).push(g);
  }
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], 'zh-Hans-CN'));
}

/** 与发布页相同的按品牌折叠选馆 UI；社区可开启「全部岩馆」首项 */
function GymBrandAccordion({
  groupedGyms,
  selectedGymId,
  onSelectGym,
  gyms,
  showAllGymsOption
}) {
  const [openBrands, setOpenBrands] = useState(() => new Set());

  useEffect(() => {
    if (!selectedGymId) {
      return;
    }
    const g = gyms.find(x => x.id === selectedGymId);
    if (!g) {
      return;
    }
    const { brand } = deriveBrandBranch(g);
    setOpenBrands(prev => new Set([...prev, brand]));
  }, [selectedGymId, gyms]);

  const toggleBrandOpen = brandKey => {
    setOpenBrands(prev => {
      const next = new Set(prev);
      if (next.has(brandKey)) {
        next.delete(brandKey);
      } else {
        next.add(brandKey);
      }
      return next;
    });
  };

  return (
    <View style={styles.gymAccordion}>
      {showAllGymsOption ? (
        <View style={styles.gymBrandBlock}>
          <TouchableOpacity
            style={[
              styles.gymBrandHeader,
              selectedGymId === '' && styles.gymBrandHeaderSelected
            ]}
            onPress={() => onSelectGym('')}
            activeOpacity={0.88}
          >
            <View style={styles.gymBrandHeaderText}>
              <Text
                style={[
                  styles.gymBrandTitle,
                  selectedGymId === '' && styles.gymBrandTitleSelected
                ]}
              >
                全部岩馆
              </Text>
            </View>
            <Text
              style={[
                styles.gymBrandSingleHint,
                selectedGymId === '' && styles.gymBrandSingleHintOn
              ]}
            >
              {selectedGymId === '' ? '已选' : '选择'}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}
      {groupedGyms.map(([brand, list]) => {
        const isMulti = list.length > 1;
        const isOpen = openBrands.has(brand);
        const selectedGym = list.find(g => g.id === selectedGymId);
        const selectedInBrand = Boolean(selectedGym);

        return (
          <View key={brand} style={styles.gymBrandBlock}>
            <TouchableOpacity
              style={[styles.gymBrandHeader, selectedInBrand && styles.gymBrandHeaderSelected]}
              onPress={() => {
                if (!isMulti) {
                  onSelectGym(list[0].id);
                  return;
                }
                toggleBrandOpen(brand);
              }}
              activeOpacity={0.88}
            >
              <View style={styles.gymBrandHeaderText}>
                <Text
                  style={[styles.gymBrandTitle, selectedInBrand && styles.gymBrandTitleSelected]}
                >
                  {brand}
                </Text>
                {isMulti && !isOpen && selectedGym ? (
                  <Text style={styles.gymBrandCollapsedBranch} numberOfLines={1}>
                    {deriveBrandBranch(selectedGym).branch || selectedGym.name}
                  </Text>
                ) : null}
              </View>
              {isMulti ? (
                <Text style={styles.gymBrandChevron}>{isOpen ? '▼' : '▶'}</Text>
              ) : (
                <Text
                  style={[
                    styles.gymBrandSingleHint,
                    selectedGymId === list[0].id && styles.gymBrandSingleHintOn
                  ]}
                >
                  {selectedGymId === list[0].id ? '已选' : '选择'}
                </Text>
              )}
            </TouchableOpacity>

            {isMulti && isOpen ? (
              <View style={styles.gymBranchWrap}>
                {list.map(gym => {
                  const { branch } = deriveBrandBranch(gym);
                  const chipLabel = branch || gym.name;
                  return (
                    <TouchableOpacity
                      key={gym.id}
                      style={[
                        styles.gymBranchChip,
                        selectedGymId === gym.id && styles.gymBranchChipActive
                      ]}
                      onPress={() => onSelectGym(gym.id)}
                      activeOpacity={0.88}
                    >
                      <Text
                        style={[
                          styles.gymBranchChipText,
                          selectedGymId === gym.id && styles.gymBranchChipTextActive
                        ]}
                        numberOfLines={2}
                      >
                        {chipLabel}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function UploadScreen({
  gyms,
  uploadGymId,
  setUploadGymId,
  publishGrade,
  setPublishGrade,
  publishTitle,
  setPublishTitle,
  uploadSubmitting,
  uploadError,
  videoPayload,
  assetUploadPhase,
  assetUploadError,
  onPickVideo,
  onClearVideo,
  onPublish
}) {
  const groupedGyms = useMemo(() => groupGymsByBrand(gyms || []), [gyms]);
  const [gymListCollapsed, setGymListCollapsed] = useState(false);
  const [uploadGradeExpanded, setUploadGradeExpanded] = useState(false);

  const pickUploadGym = gymId => {
    setUploadGymId(gymId);
    setGymListCollapsed(true);
    setPublishGrade('');
    setUploadGradeExpanded(true);
  };

  const uploadBusy = assetUploadPhase === 'signing' || assetUploadPhase === 'uploading';
  const gradeChosen = Boolean(publishGrade);
  const canPublish =
    Boolean(videoPayload) &&
    !uploadBusy &&
    Boolean(uploadGymId) &&
    gradeChosen &&
    !uploadSubmitting;

  const storagePreview =
    videoPayload?.storageKey &&
    (videoPayload.storageKey.length > 52
      ? `${videoPayload.storageKey.slice(0, 52)}…`
      : videoPayload.storageKey);

  const gymName = gyms.find(g => g.id === uploadGymId)?.name || '—';

  return (
    <View>
      <Text style={styles.pageTitle}>发布视频</Text>
      <Text style={styles.pageCopy}>
        上传 Beta 视频，选择岩馆与难度；有线路档案时会自动关联同难度线路，并同步到岩友社区。
      </Text>

      {!videoPayload && !uploadBusy ? (
        <TouchableOpacity
          style={styles.videoDropZone}
          onPress={onPickVideo}
          activeOpacity={0.88}
        >
          <View style={styles.videoDropInner}>
            <Text style={styles.videoDropPlus}>+</Text>
            <Text style={styles.videoDropTitle}>上传视频</Text>
            <Text style={styles.videoDropHintSingle}>
              Beta 视频会进入公开线路流，岩友可按身高、风格等筛选参考你的过线方式。
            </Text>
          </View>
        </TouchableOpacity>
      ) : null}

      {uploadBusy ? (
        <View style={styles.videoBusyPlate}>
          <ActivityIndicator size="large" color={palette.clay} />
          <Text style={styles.videoBusyTitle}>
            {assetUploadPhase === 'signing' ? '正在获取上传凭证…' : '正在上传视频…'}
          </Text>
          <Text style={styles.mutedText}>请保持网络畅通，上传完成前请勿离开本页</Text>
        </View>
      ) : null}

      {videoPayload && !uploadBusy ? (
        <View style={styles.videoPreviewCard}>
          <View style={styles.videoPreviewThumb}>
            <Text style={styles.videoPreviewPlay}>▶</Text>
          </View>
          <View style={styles.videoPreviewBody}>
            <Text style={styles.videoPreviewName} numberOfLines={2}>
              {videoPayload.label}
            </Text>
            <Text style={styles.mutedText} numberOfLines={1}>
              已上传 · {storagePreview}
            </Text>
            <View style={styles.videoPreviewActions}>
              <TouchableOpacity style={styles.videoReplaceLink} onPress={onPickVideo}>
                <Text style={styles.videoReplaceLinkText}>更换视频</Text>
              </TouchableOpacity>
              <Text style={styles.videoPreviewActionSep}>·</Text>
              <TouchableOpacity style={styles.videoRemoveLink} onPress={onClearVideo}>
                <Text style={styles.videoRemoveLinkText}>移除</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : null}

      {assetUploadError ? <Text style={styles.formErrorText}>{assetUploadError}</Text> : null}

      <View style={[styles.sectionHeader, styles.sectionHeaderGymRow]}>
        <View style={styles.sectionHeaderLeft}>
          <Text style={styles.sectionTitle}>岩馆</Text>
          <TouchableOpacity
            style={styles.gymCollapseToggle}
            onPress={() => setGymListCollapsed(v => !v)}
            hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={gymListCollapsed ? '展开岩馆列表' : '收起岩馆列表'}
          >
            <Text style={styles.gymCollapseToggleText}>{gymListCollapsed ? '展开' : '收起'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {gymListCollapsed ? (
        <TouchableOpacity
          style={styles.gymCollapsedSummary}
          onPress={() => setGymListCollapsed(false)}
          activeOpacity={0.85}
        >
          <Text style={styles.gymCollapsedSummaryText} numberOfLines={2}>
            当前岩馆：{gyms.find(g => g.id === uploadGymId)?.name || '未选择'}
          </Text>
        </TouchableOpacity>
      ) : (
        <GymBrandAccordion
          groupedGyms={groupedGyms}
          selectedGymId={uploadGymId}
          onSelectGym={pickUploadGym}
          gyms={gyms}
        />
      )}

      <View style={[styles.sectionHeader, styles.sectionHeaderGymRow]}>
        <View style={styles.sectionHeaderLeft}>
          <Text style={styles.sectionTitle}>难度</Text>
          <TouchableOpacity
            style={[
              styles.filterChip,
              styles.communityGradeDropdownChip,
              styles.filterChipActive
            ]}
            onPress={() => setUploadGradeExpanded(v => !v)}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            accessibilityRole="button"
            accessibilityLabel={
              uploadGradeExpanded
                ? '收起难度'
                : publishGrade
                  ? `当前难度 ${publishGrade}，点击更改`
                  : '展开选择难度 V1 至 V10'
            }
            activeOpacity={0.88}
          >
            <Text style={[styles.filterChipText, styles.filterChipTextActive]}>
              {uploadGradeExpanded ? `V1–V10 ▲` : publishGrade ? publishGrade : '选择难度 ▼'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {uploadGradeExpanded ? (
        <View style={styles.gradePickerBlock}>
          <View style={styles.gradePickerWrap}>
            {V_GRADES.map(g => (
              <TouchableOpacity
                key={g}
                style={[styles.gradePickerChip, publishGrade === g && styles.gradePickerChipActive]}
                onPress={() => {
                  setPublishGrade(g);
                  setUploadGradeExpanded(false);
                }}
                activeOpacity={0.88}
              >
                <Text
                  style={[
                    styles.gradePickerChipText,
                    publishGrade === g && styles.gradePickerChipTextActive
                  ]}
                >
                  {g}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ) : null}

      <View style={styles.fieldBlock}>
        <Text style={styles.fieldLabel}>标题（可选）</Text>
        <TextInput
          value={publishTitle}
          onChangeText={setPublishTitle}
          placeholder="例如：静态控髋版、屋檐脚跟锁定"
          placeholderTextColor="#A39A91"
          style={styles.textField}
        />
      </View>

      <View style={styles.formList}>
        <FormRow label="岩馆" value={gymName} />
        <FormRow label="难度" value={publishGrade ? publishGrade : '待选择'} />
        <FormRow label="可见范围" value="公开 · 线路页 Beta 流与社区" />
      </View>

      {uploadError ? <Text style={styles.formErrorText}>{uploadError}</Text> : null}

      <TouchableOpacity
        style={[styles.primaryActionFull, (!canPublish || uploadSubmitting) && styles.primaryActionDisabled]}
        onPress={onPublish}
        disabled={!canPublish}
      >
        <Text style={styles.primaryActionText}>
          {uploadSubmitting
            ? '正在发布...'
            : !videoPayload
              ? '请先上传视频'
              : uploadBusy
                ? '等待上传完成…'
                : !uploadGymId
                  ? '请先选择岩馆'
                  : !publishGrade
                    ? '请先选择难度'
                    : '发布到社区与线路页'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

function CommunityVideoDetailScreen({ videoId, onBack }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailError, setDetailError] = useState('');
  const [commentText, setCommentText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setDetailError('');
      try {
        const d = await apiGet(`/api/community/videos/${encodeURIComponent(videoId)}`);
        if (active) {
          setDetail(d);
        }
      } catch (error) {
        if (active) {
          setDetailError('加载失败');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [videoId]);

  const reload = async () => {
    setLoading(true);
    setDetailError('');
    try {
      const d = await apiGet(`/api/community/videos/${encodeURIComponent(videoId)}`);
      setDetail(d);
    } catch (error) {
      setDetailError('加载失败');
    } finally {
      setLoading(false);
    }
  };

  const sendComment = async () => {
    const text = commentText.trim();
    if (!text || sending) {
      return;
    }

    try {
      setSending(true);
      const updated = await apiPost(`/api/community/videos/${encodeURIComponent(videoId)}/comments`, {
        body: text
      });
      setDetail(updated);
      setCommentText('');
      setDetailError('');
    } catch (error) {
      setDetailError('评论发送失败');
    } finally {
      setSending(false);
    }
  };

  const playbackUri = detail?.playbackUrl || COMMUNITY_FALLBACK_VIDEO;

  return (
    <View style={styles.communityDetailShell}>
      <TouchableOpacity style={styles.communityDetailBack} onPress={onBack} activeOpacity={0.85}>
        <Text style={styles.communityDetailBackText}>← 返回社区</Text>
      </TouchableOpacity>

      {loading && !detail ? (
        <InlineLoading label="加载视频…" />
      ) : detailError && !detail ? (
        <InlineError label={detailError} onPress={reload} />
      ) : detail ? (
        <View>
          <Video
            source={{ uri: playbackUri }}
            style={styles.communityDetailVideo}
            useNativeControls
            resizeMode={ResizeMode.CONTAIN}
          />

          <Text style={styles.communityDetailTitle}>{detail.title}</Text>
          <Text style={styles.mutedText}>
            {detail.author} · {detail.authorLevel} · {detail.gymName}
          </Text>
          <Text style={styles.mutedText}>
            {detail.routeName} · {detail.grade} · {detail.duration} · {detail.style}
          </Text>
          <View style={styles.communityDetailMetaRow}>
            <Text style={styles.communityStat}>♥ {detail.likes}</Text>
            <Text style={styles.communityStat}>
              💬 {Array.isArray(detail.comments) ? detail.comments.length : detail.comments ?? 0}
            </Text>
            {detail.official ? <Text style={styles.miniBadge}>官方推荐</Text> : null}
          </View>

          <Text style={[styles.sectionTitle, styles.communityDetailCommentsTitle]}>评论</Text>
          {!Array.isArray(detail.comments) || detail.comments.length === 0 ? (
            <Text style={styles.mutedText}>暂无评论，第一个发言吧。</Text>
          ) : (
            detail.comments.map(c => (
              <View key={c.id} style={styles.communityCommentCard}>
                <Text style={styles.communityCommentAuthor}>{c.author}</Text>
                <Text style={styles.communityCommentBody}>{c.body}</Text>
              </View>
            ))
          )}

          <View style={styles.communityCommentComposer}>
            <TextInput
              value={commentText}
              onChangeText={setCommentText}
              placeholder="写一条评论…"
              placeholderTextColor="#A39A91"
              style={styles.communityCommentInput}
              multiline
            />
            <TouchableOpacity
              style={[styles.communityCommentSend, sending && styles.primaryActionDisabled]}
              onPress={sendComment}
              disabled={sending}
            >
              <Text style={styles.communityCommentSendText}>{sending ? '发送中…' : '发送'}</Text>
            </TouchableOpacity>
          </View>

          {detailError && detail ? <Text style={styles.formErrorText}>{detailError}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

function CommunityScreen({
  gyms,
  feed,
  loading,
  error,
  gymFilter,
  setGymFilter,
  gradeFilter,
  setGradeFilter,
  onOpenVideo,
  onReloadFeed
}) {
  const [gradePickerExpanded, setGradePickerExpanded] = useState(false);
  const [gymPickerCollapsed, setGymPickerCollapsed] = useState(true);
  const groupedGyms = useMemo(() => groupGymsByBrand(gyms || []), [gyms]);

  const pickCommunityGym = gymId => {
    setGymFilter(gymId);
    setGymPickerCollapsed(true);
    setGradeFilter('');
    setGradePickerExpanded(true);
  };

  return (
    <View>
      <Text style={styles.pageTitle}>岩友社区</Text>
      <Text style={styles.pageCopy}>按岩馆与难度筛选不同线路上的 Beta 与分享视频。</Text>

      <View style={[styles.sectionHeader, styles.sectionHeaderGymRow]}>
        <View style={styles.sectionHeaderLeft}>
          <Text style={styles.sectionTitle}>岩馆</Text>
          <TouchableOpacity
            style={styles.gymCollapseToggle}
            onPress={() => setGymPickerCollapsed(v => !v)}
            hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={gymPickerCollapsed ? '筛选岩馆' : '收起岩馆列表'}
          >
            <Text style={styles.gymCollapseToggleText}>
              {gymPickerCollapsed ? '筛选' : '收起'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {gymPickerCollapsed ? (
        <TouchableOpacity
          style={styles.gymCollapsedSummary}
          onPress={() => setGymPickerCollapsed(false)}
          activeOpacity={0.85}
        >
          <Text style={styles.gymCollapsedSummaryText} numberOfLines={2}>
            {gymFilter === ''
              ? '当前筛选：全部岩馆'
              : `当前岩馆：${gyms.find(g => g.id === gymFilter)?.name || ''}`}
          </Text>
        </TouchableOpacity>
      ) : (
        <GymBrandAccordion
          groupedGyms={groupedGyms}
          selectedGymId={gymFilter}
          onSelectGym={pickCommunityGym}
          gyms={gyms}
          showAllGymsOption
        />
      )}

      <View style={[styles.sectionHeader, styles.sectionHeaderGymRow]}>
        <View style={styles.sectionHeaderLeft}>
          <Text style={styles.sectionTitle}>难度</Text>
          <TouchableOpacity
            style={[
              styles.filterChip,
              styles.communityGradeDropdownChip,
              styles.filterChipActive
            ]}
            onPress={() => setGradePickerExpanded(v => !v)}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            accessibilityRole="button"
            accessibilityLabel={
              gradePickerExpanded
                ? '收起难度筛选'
                : gradeFilter === ''
                  ? '当前为全部难度，点击展开筛选 V1–V10'
                  : `当前难度 ${gradeFilter}，点击更改`
            }
            activeOpacity={0.88}
          >
            <Text style={[styles.filterChipText, styles.filterChipTextActive]}>
              {gradePickerExpanded ? `V1–V10 ▲` : gradeFilter === '' ? '全部' : gradeFilter}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {gradePickerExpanded ? (
        <View style={styles.gradePickerBlock}>
          <View style={styles.gradePickerWrap}>
            <TouchableOpacity
              style={[styles.gradePickerChip, gradeFilter === '' && styles.gradePickerChipActive]}
              onPress={() => {
                setGradeFilter('');
                setGradePickerExpanded(false);
              }}
              activeOpacity={0.88}
            >
              <Text
                style={[
                  styles.gradePickerChipText,
                  gradeFilter === '' && styles.gradePickerChipTextActive
                ]}
              >
                全部
              </Text>
            </TouchableOpacity>
            {V_GRADES.map(g => (
              <TouchableOpacity
                key={g}
                style={[styles.gradePickerChip, gradeFilter === g && styles.gradePickerChipActive]}
                onPress={() => {
                  setGradeFilter(g);
                  setGradePickerExpanded(false);
                }}
                activeOpacity={0.88}
              >
                <Text
                  style={[
                    styles.gradePickerChipText,
                    gradeFilter === g && styles.gradePickerChipTextActive
                  ]}
                >
                  {g}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ) : null}

      {loading && feed.length === 0 ? (
        <InlineLoading label="正在加载社区视频" />
      ) : error && feed.length === 0 ? (
        <InlineError label={error} onPress={onReloadFeed} />
      ) : (
        feed.map(item => (
          <TouchableOpacity
            key={item.id}
            style={styles.communityCard}
            onPress={() => onOpenVideo(item.id)}
          >
            <View style={styles.videoThumb}>
              <View style={styles.thumbHoldOne} />
              <View style={styles.thumbHoldTwo} />
              <Text style={styles.playIcon}>▶</Text>
            </View>
            <View style={styles.videoBody}>
              <Text style={styles.videoTitle}>{item.title}</Text>
              <Text style={styles.mutedText}>
                {item.author} · {item.authorLevel} · {item.gymName}
              </Text>
              <Text style={styles.mutedText}>
                {item.routeName} · {item.grade} · {item.duration} · {item.style}
              </Text>
              <View style={styles.communityMetaRow}>
                <Text style={styles.communityStat}>♥ {item.likes}</Text>
                <Text style={styles.communityStat}>💬 {item.comments}</Text>
                {item.official ? <Text style={styles.miniBadge}>官方推荐</Text> : null}
              </View>
            </View>
          </TouchableOpacity>
        ))
      )}
    </View>
  );
}

function MeScreen({ me }) {
  return (
    <View>
      <Text style={styles.pageTitle}>我的训练</Text>
      <Text style={styles.pageCopy}>
        过去 7 天记录训练 {me.summary.analyses} 次，完成率变化 {me.summary.completionDelta}，摆动峰值变化{' '}
        {me.summary.swingDelta}。
      </Text>

      <View style={styles.profileCard}>
        <View>
          <Text style={styles.profileName}>
            {me.user.name} · {me.user.level}
          </Text>
          <Text style={styles.profileCopy}>{me.user.focus}</Text>
        </View>
        <Text style={styles.profileBadge}>Lv. 07</Text>
      </View>

      <View style={styles.metricGrid}>
        <Metric label="分析次数" value={me.summary.analyses} />
        <Metric label="完成率" value={me.summary.completionDelta} />
        <Metric label="摆动峰值" value={me.summary.swingDelta} />
      </View>

      <SectionHeader title="我的Beta" action="最近" />
      {me.recentReviews.map(item => (
        <View key={item.id} style={styles.reviewPreview}>
          <Text style={styles.reviewPreviewTitle}>{item.title}</Text>
          <Text style={styles.mutedText}>{item.subtitle}</Text>
        </View>
      ))}
    </View>
  );
}

function CenteredState({ title, copy, actionLabel, onPress, loading }) {
  return (
    <View style={styles.centeredState}>
      {loading && <ActivityIndicator size="large" color={palette.clay} />}
      <Text style={styles.centeredTitle}>{title}</Text>
      <Text style={styles.centeredCopy}>{copy}</Text>
      {actionLabel ? (
        <TouchableOpacity style={styles.primaryActionSlim} onPress={onPress}>
          <Text style={styles.primaryActionText}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function InlineLoading({ label, large }) {
  return (
    <View style={styles.inlineState}>
      <ActivityIndicator size={large ? 'large' : 'small'} color={palette.clay} />
      <Text style={styles.inlineStateText}>{label}</Text>
    </View>
  );
}

function InlineError({ label, onPress }) {
  return (
    <View style={styles.inlineState}>
      <Text style={styles.inlineErrorText}>{label}</Text>
      <TouchableOpacity style={styles.retryButton} onPress={onPress}>
        <Text style={styles.retryButtonText}>重试</Text>
      </TouchableOpacity>
    </View>
  );
}

const MESSAGE_ACTION_BUTTONS = [
  {
    id: 'likes',
    line1: 'Beta 鼓掌',
    line2: '线路与社区喝彩',
    border: '#1F7A5B',
    tint: 'rgba(31,122,91,0.07)',
    badge: 0
  },
  {
    id: 'follow',
    line1: '岩友关注',
    line2: '粉丝与同墙动态',
    border: '#C45D35',
    tint: 'rgba(196,93,53,0.08)',
    badge: 0
  },
  {
    id: 'reply',
    line1: '讨论 · @',
    line2: '评论与提及',
    border: '#2A3442',
    tint: 'rgba(42,52,66,0.06)',
    badge: 0
  }
];

const MOCK_DM_THREADS = [
  {
    id: 'sys',
    name: 'BetaBoard 小助手',
    preview: '欢迎加入岩友社区 · 新手指南已送达',
    time: '10:24',
    unread: 2
  },
  {
    id: 'gym',
    name: '闪电室内攀岩馆',
    preview: '本周换线清单已更新，欢迎来爬',
    time: '昨天',
    unread: 0
  },
  {
    id: 'buddy',
    name: '攀岩搭子_小林',
    preview: '周六福田香蕉下午局还去吗？',
    time: '周一',
    unread: 1
  },
  {
    id: 'official',
    name: '岩友活动官方',
    preview: '「春日嗑线」活动火热报名中',
    time: '3天前',
    unread: 0
  }
];

function MessagesScreen() {
  return (
    <View style={styles.messagesShell}>
      <View style={styles.messagesTopBar}>
        <Text style={styles.messagesScreenTitle}>消息</Text>
        <TouchableOpacity hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} activeOpacity={0.7}>
          <Text style={styles.messagesTopAction}>清除未读</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.messagesInteractionEyebrow}>岩场互动</Text>
      <View style={styles.messagesActionButtonRow}>
        {MESSAGE_ACTION_BUTTONS.map(btn => (
          <TouchableOpacity
            key={btn.id}
            style={[
              styles.messagesActionBtn,
              { borderColor: btn.border, backgroundColor: btn.tint }
            ]}
            activeOpacity={0.88}
          >
            {btn.badge > 0 ? (
              <View style={styles.messagesActionBadgeCorner}>
                <Text style={styles.messagesActionBadgeCornerText}>
                  {btn.badge > 99 ? '99+' : String(btn.badge)}
                </Text>
              </View>
            ) : null}
            <Text style={styles.messagesActionBtnTitle}>{btn.line1}</Text>
            <Text style={styles.messagesActionBtnSub} numberOfLines={2}>
              {btn.line2}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.messagesDivider} />

      <Text style={styles.messagesSectionHead}>私信</Text>

      {MOCK_DM_THREADS.map(thread => (
        <TouchableOpacity key={thread.id} style={styles.messagesDmRow} activeOpacity={0.86}>
          <View style={styles.messagesAvatar}>
            <Text style={styles.messagesAvatarText}>{thread.name.slice(0, 1)}</Text>
          </View>
          <View style={styles.messagesDmMid}>
            <Text style={styles.messagesDmName}>{thread.name}</Text>
            <Text style={styles.messagesDmPreview} numberOfLines={1}>
              {thread.preview}
            </Text>
          </View>
          <View style={styles.messagesDmRight}>
            <Text style={styles.messagesDmTime}>{thread.time}</Text>
            {thread.unread > 0 ? (
              <View style={styles.messagesUnreadPill}>
                <Text style={styles.messagesUnreadText}>
                  {thread.unread > 99 ? '99+' : String(thread.unread)}
                </Text>
              </View>
            ) : null}
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function SectionHeader({ title, action }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.sectionAction}>{action}</Text>
    </View>
  );
}

function Metric({ label, value }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function FormRow({ label, value }) {
  return (
    <View style={styles.formRow}>
      <Text style={styles.formLabel}>{label}</Text>
      <Text style={styles.formValue}>{value}</Text>
    </View>
  );
}

function MetaToken({ text }) {
  return (
    <View style={styles.metaToken}>
      <Text style={styles.metaTokenText}>{text}</Text>
    </View>
  );
}

function StatChip({ label, value, accent }) {
  return (
    <View style={[styles.statChip, { borderColor: accent }]}>
      <Text style={styles.statChipLabel}>{label}</Text>
      <Text style={styles.statChipValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    backgroundColor: palette.bg
  },
  backgroundLayer: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden'
  },
  wallDot: {
    position: 'absolute',
    borderRadius: 14,
    opacity: 0.2
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  brand: {
    fontSize: 32,
    fontWeight: '900',
    color: palette.ink,
    letterSpacing: -1
  },
  headerMeta: {
    marginTop: 3,
    color: palette.stone,
    fontSize: 12,
    letterSpacing: 0.4
  },
  scanButton: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: palette.ink,
    alignItems: 'center',
    justifyContent: 'center'
  },
  scanIcon: {
    color: palette.chalk,
    fontSize: 18,
    fontWeight: '900'
  },
  content: {
    flex: 1
  },
  contentInner: {
    paddingHorizontal: 20,
    paddingBottom: 118
  },
  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28
  },
  centeredTitle: {
    marginTop: 18,
    color: palette.ink,
    fontSize: 28,
    fontWeight: '900',
    textAlign: 'center'
  },
  centeredCopy: {
    marginTop: 10,
    color: palette.stone,
    textAlign: 'center',
    lineHeight: 21
  },
  primaryActionSlim: {
    marginTop: 18,
    backgroundColor: palette.clay,
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 12
  },
  heroCard: {
    backgroundColor: palette.slate,
    borderRadius: 28,
    padding: 22,
    overflow: 'hidden'
  },
  gymCarouselSection: {
    marginBottom: 22
  },
  gymCarouselEmpty: {
    paddingVertical: 28,
    textAlign: 'center',
    color: palette.stone,
    fontWeight: '700',
    fontSize: 15
  },
  gymCarouselSlide: {
    overflow: 'hidden'
  },
  gymCarouselCard: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E1D8C8',
    overflow: 'hidden'
  },
  gymCarouselCover: {
    width: '100%',
    height: 196,
    backgroundColor: '#E8E2D8'
  },
  gymCarouselName: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    fontWeight: '900',
    color: palette.ink
  },
  gymCarouselDots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 12
  },
  gymCarouselDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#CFC2AF'
  },
  gymCarouselDotOn: {
    width: 20,
    backgroundColor: palette.ink
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  heroEyebrow: {
    color: palette.lime,
    fontWeight: '900',
    letterSpacing: 1,
    fontSize: 12
  },
  heroPill: {
    color: palette.ink,
    backgroundColor: palette.chalk,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    fontWeight: '800',
    fontSize: 12
  },
  heroTitle: {
    marginTop: 18,
    color: palette.chalk,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '900',
    letterSpacing: -1
  },
  heroCopy: {
    marginTop: 12,
    color: '#D7DCE4',
    lineHeight: 22,
    fontSize: 15
  },
  heroStats: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18
  },
  statChip: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(255,255,255,0.04)'
  },
  statChipLabel: {
    color: '#C7CDD8',
    fontSize: 11
  },
  statChipValue: {
    marginTop: 5,
    color: palette.chalk,
    fontSize: 20,
    fontWeight: '900'
  },
  wallPreview: {
    marginTop: 22,
    height: 138,
    borderRadius: 22,
    backgroundColor: '#1E2734',
    overflow: 'hidden',
    justifyContent: 'center'
  },
  wallLine: {
    position: 'absolute',
    left: 34,
    right: 34,
    top: 22,
    bottom: 22,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.09)',
    borderRadius: 18
  },
  hold: {
    position: 'absolute',
    borderRadius: 16
  },
  holdBlack: {
    width: 62,
    height: 38,
    backgroundColor: '#323844',
    top: 24,
    left: 26,
    transform: [{ rotate: '-12deg' }]
  },
  holdLime: {
    width: 34,
    height: 34,
    backgroundColor: palette.lime,
    right: 42,
    top: 48,
    transform: [{ rotate: '18deg' }]
  },
  holdMoss: {
    width: 54,
    height: 28,
    backgroundColor: palette.moss,
    left: 118,
    bottom: 26,
    transform: [{ rotate: '30deg' }]
  },
  sectionHeader: {
    marginTop: 26,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  sectionHeaderGymRow: {
    justifyContent: 'flex-start'
  },
  communityGradeDropdownChip: {
    marginLeft: 2
  },
  sectionTitle: {
    color: palette.ink,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.4
  },
  sectionAction: {
    color: palette.clay,
    fontWeight: '900',
    fontSize: 13
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1
  },
  gymCollapseToggle: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: 'rgba(27,26,24,0.06)',
    borderWidth: 1,
    borderColor: '#D4C9B8'
  },
  gymCollapseToggleText: {
    color: palette.ink,
    fontWeight: '900',
    fontSize: 13
  },
  gymCollapsedSummary: {
    marginBottom: 4,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E1D8C8',
    backgroundColor: 'rgba(255,255,255,0.82)'
  },
  gymCollapsedSummaryText: {
    color: palette.ink,
    fontWeight: '800',
    fontSize: 14,
    lineHeight: 20
  },
  gymBand: {
    backgroundColor: 'rgba(255,255,255,0.7)',
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E1D8C8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  gymName: {
    fontSize: 18,
    fontWeight: '900',
    color: palette.ink
  },
  mutedText: {
    color: palette.stone,
    lineHeight: 20
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EAF5EF',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.moss,
    marginRight: 8
  },
  liveText: {
    color: palette.moss,
    fontWeight: '900'
  },
  routeCard: {
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E1D8C8',
    flexDirection: 'row',
    overflow: 'hidden',
    marginBottom: 12
  },
  routeStripe: {
    width: 18
  },
  routeCardBody: {
    flex: 1,
    padding: 16
  },
  routeCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10
  },
  routeName: {
    fontSize: 18,
    fontWeight: '900',
    color: palette.ink
  },
  gradePill: {
    minWidth: 54,
    height: 40,
    borderRadius: 14,
    backgroundColor: palette.ink,
    alignItems: 'center',
    justifyContent: 'center'
  },
  gradeText: {
    color: palette.chalk,
    fontWeight: '900'
  },
  routeMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12
  },
  metaToken: {
    backgroundColor: '#EFE7DA',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  metaTokenText: {
    color: palette.stone,
    fontWeight: '800',
    fontSize: 12
  },
  accentCard: {
    backgroundColor: '#FFF4E7',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#F0D6BF',
    padding: 18
  },
  reviewPreview: {
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E1D8C8',
    padding: 16,
    marginBottom: 12
  },
  reviewPreviewTitle: {
    color: palette.ink,
    fontSize: 17,
    fontWeight: '900',
    marginBottom: 6
  },
  routeHero: {
    backgroundColor: palette.ink,
    borderRadius: 28,
    padding: 20
  },
  routeHeroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  routeMarker: {
    width: 70,
    height: 14,
    borderRadius: 999
  },
  routeHeroGrade: {
    color: palette.lime,
    fontSize: 28,
    fontWeight: '900'
  },
  routeHeroTitle: {
    marginTop: 18,
    fontSize: 34,
    fontWeight: '900',
    color: palette.chalk,
    letterSpacing: -1
  },
  routeHeroMeta: {
    marginTop: 8,
    color: '#D0D5DC',
    lineHeight: 22
  },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12
  },
  tag: {
    backgroundColor: '#313844',
    color: palette.chalk,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: 'hidden',
    fontWeight: '800'
  },
  routeHeroFooter: {
    marginTop: 18,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
    paddingTop: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12
  },
  routeHeroFooterText: {
    color: '#D0D5DC',
    fontSize: 12,
    fontWeight: '700'
  },
  routeUploadCta: {
    marginTop: 16,
    marginBottom: 4,
    backgroundColor: palette.ink,
    borderRadius: 18,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center'
  },
  metricGrid: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14
  },
  metric: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderWidth: 1,
    borderColor: '#E1D8C8',
    borderRadius: 22,
    padding: 14
  },
  metricValue: {
    fontSize: 24,
    fontWeight: '900',
    color: palette.ink
  },
  metricLabel: {
    marginTop: 5,
    color: palette.stone
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14
  },
  primaryAction: {
    flex: 1,
    backgroundColor: palette.clay,
    borderRadius: 18,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center'
  },
  primaryActionFull: {
    backgroundColor: palette.clay,
    borderRadius: 18,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18
  },
  primaryActionDisabled: {
    opacity: 0.6
  },
  primaryActionText: {
    color: palette.chalk,
    fontWeight: '900',
    fontSize: 16
  },
  secondaryAction: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderWidth: 1,
    borderColor: '#CFC2AF',
    borderRadius: 18,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center'
  },
  secondaryActionText: {
    color: palette.ink,
    fontWeight: '900'
  },
  videoCard: {
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderWidth: 1,
    borderColor: '#E1D8C8',
    borderRadius: 22,
    padding: 10,
    marginBottom: 12,
    flexDirection: 'row'
  },
  videoThumb: {
    width: 94,
    height: 94,
    borderRadius: 18,
    backgroundColor: '#20252E',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    overflow: 'hidden'
  },
  thumbHoldOne: {
    position: 'absolute',
    top: 18,
    left: 14,
    width: 34,
    height: 18,
    backgroundColor: palette.moss,
    borderRadius: 12,
    transform: [{ rotate: '-18deg' }]
  },
  thumbHoldTwo: {
    position: 'absolute',
    right: 12,
    bottom: 20,
    width: 24,
    height: 24,
    backgroundColor: palette.clay,
    borderRadius: 10,
    transform: [{ rotate: '14deg' }]
  },
  playIcon: {
    color: palette.lime,
    fontSize: 24,
    fontWeight: '900'
  },
  videoBody: {
    flex: 1,
    justifyContent: 'center'
  },
  videoTitle: {
    fontSize: 17,
    color: palette.ink,
    fontWeight: '900'
  },
  miniBadge: {
    backgroundColor: palette.lime,
    color: palette.ink,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
    overflow: 'hidden',
    fontWeight: '900'
  },
  miniBadgeAlt: {
    backgroundColor: '#E6F3EF',
    color: palette.moss,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
    overflow: 'hidden',
    fontWeight: '900'
  },
  pageTitle: {
    color: palette.ink,
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: -1
  },
  pageCopy: {
    color: palette.stone,
    lineHeight: 22,
    marginTop: 6,
    marginBottom: 18
  },
  videoDropZone: {
    borderWidth: 2,
    borderColor: '#C9B8A4',
    borderStyle: 'dashed',
    borderRadius: 26,
    minHeight: 208,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingVertical: 28,
    marginBottom: 16,
    backgroundColor: 'rgba(255,255,255,0.92)'
  },
  videoDropInner: {
    alignItems: 'center',
    maxWidth: 312,
    paddingHorizontal: 4
  },
  videoDropPlus: {
    fontSize: 52,
    fontWeight: '200',
    color: palette.stone,
    lineHeight: 56,
    marginBottom: 10,
    letterSpacing: -2
  },
  videoDropTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: palette.ink,
    marginBottom: 14,
    textAlign: 'center'
  },
  videoDropHintSingle: {
    color: palette.stone,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center'
  },
  videoDropHintWrap: {
    alignSelf: 'stretch',
    gap: 10
  },
  videoDropHintLine: {
    color: palette.stone,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center'
  },
  videoDropHintSecond: {
    marginTop: 2
  },
  videoDropEm: {
    fontWeight: '900',
    color: palette.ink
  },
  videoBusyPlate: {
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#E1D8C8',
    backgroundColor: 'rgba(255,255,255,0.92)',
    minHeight: 188,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 28,
    marginBottom: 16,
    gap: 12
  },
  videoBusyTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: palette.ink,
    marginTop: 8,
    textAlign: 'center'
  },
  videoPreviewCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E1D8C8',
    padding: 12,
    marginBottom: 16,
    gap: 14
  },
  videoPreviewThumb: {
    width: 100,
    height: 100,
    borderRadius: 18,
    backgroundColor: '#1D2430',
    alignItems: 'center',
    justifyContent: 'center'
  },
  videoPreviewPlay: {
    color: palette.lime,
    fontSize: 28,
    fontWeight: '900'
  },
  videoPreviewBody: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 100
  },
  videoPreviewName: {
    fontSize: 16,
    fontWeight: '900',
    color: palette.ink,
    marginBottom: 6
  },
  videoPreviewActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    flexWrap: 'wrap'
  },
  videoReplaceLink: {
    paddingVertical: 4
  },
  videoReplaceLinkText: {
    color: palette.moss,
    fontWeight: '900',
    fontSize: 14
  },
  videoPreviewActionSep: {
    color: palette.stone,
    fontWeight: '700'
  },
  videoRemoveLink: {
    paddingVertical: 4
  },
  videoRemoveLinkText: {
    color: palette.stone,
    fontWeight: '800',
    fontSize: 14
  },
  jobStatusCard: {
    marginTop: 16,
    backgroundColor: '#FFF4E7',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#F0D6BF',
    padding: 16
  },
  jobStatusTitle: {
    color: palette.ink,
    fontSize: 16,
    fontWeight: '900'
  },
  jobStatusCopy: {
    marginTop: 6,
    color: palette.stone,
    lineHeight: 20
  },
  jobStatusProgress: {
    marginTop: 8,
    color: palette.clay,
    fontWeight: '900'
  },
  formList: {
    marginTop: 16,
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E1D8C8'
  },
  formErrorText: {
    marginTop: 14,
    color: palette.clay,
    fontWeight: '800'
  },
  formRow: {
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#ECE2D4',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16
  },
  formLabel: {
    color: palette.ink,
    fontWeight: '900'
  },
  formValue: {
    color: palette.stone,
    flexShrink: 1,
    textAlign: 'right'
  },
  playerMock: {
    height: 250,
    backgroundColor: '#1D2430',
    borderRadius: 26,
    padding: 18,
    justifyContent: 'space-between',
    overflow: 'hidden'
  },
  playerTime: {
    alignSelf: 'flex-start',
    backgroundColor: palette.lime,
    color: palette.ink,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: 'hidden',
    fontWeight: '900'
  },
  playerGrid: {
    position: 'absolute',
    left: 18,
    right: 18,
    top: 18,
    bottom: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 20
  },
  poseFrame: {
    alignSelf: 'center',
    width: 142,
    height: 142,
    justifyContent: 'center',
    alignItems: 'center'
  },
  poseLineMain: {
    position: 'absolute',
    width: 122,
    height: 88,
    borderWidth: 3,
    borderColor: palette.clay,
    borderRadius: 18,
    transform: [{ rotate: '12deg' }]
  },
  poseLineAlt: {
    position: 'absolute',
    width: 72,
    height: 72,
    borderWidth: 2,
    borderColor: palette.lime,
    borderRadius: 18,
    transform: [{ rotate: '-22deg' }]
  },
  playerCaption: {
    color: palette.chalk,
    fontWeight: '900',
    lineHeight: 20
  },
  issueRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E1D8C8',
    padding: 14,
    marginBottom: 10
  },
  issueTime: {
    width: 56,
    color: palette.clay,
    fontWeight: '900'
  },
  issueBody: {
    flex: 1
  },
  issueHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 4
  },
  issueTitle: {
    color: palette.ink,
    fontWeight: '900',
    flex: 1
  },
  severity: {
    color: palette.gold,
    fontWeight: '900'
  },
  severityHigh: {
    color: palette.clay
  },
  severityLow: {
    color: palette.moss
  },
  suggestionBox: {
    backgroundColor: palette.lime,
    borderRadius: 24,
    padding: 18
  },
  suggestionItem: {
    color: palette.ink,
    lineHeight: 22,
    fontWeight: '700',
    marginBottom: 8
  },
  profileCard: {
    backgroundColor: palette.ink,
    borderRadius: 24,
    padding: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 16
  },
  profileName: {
    color: palette.chalk,
    fontSize: 20,
    fontWeight: '900'
  },
  profileCopy: {
    marginTop: 6,
    color: '#D0D5DC',
    lineHeight: 21,
    maxWidth: 230
  },
  profileBadge: {
    backgroundColor: palette.lime,
    color: palette.ink,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    fontWeight: '900'
  },
  inlineState: {
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderWidth: 1,
    borderColor: '#E1D8C8',
    borderRadius: 22,
    padding: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10
  },
  inlineStateText: {
    color: palette.stone,
    textAlign: 'center'
  },
  inlineErrorText: {
    color: palette.clay,
    textAlign: 'center',
    fontWeight: '700'
  },
  retryButton: {
    marginTop: 6,
    backgroundColor: palette.ink,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8
  },
  retryButtonText: {
    color: palette.chalk,
    fontWeight: '900'
  },
  tabBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    backgroundColor: palette.ink,
    borderRadius: 24,
    padding: 6,
    flexDirection: 'row',
    justifyContent: 'space-between'
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 58,
    borderRadius: 18
  },
  tabItemActive: {
    backgroundColor: palette.lime
  },
  tabIcon: {
    color: palette.chalk,
    fontSize: 18,
    fontWeight: '900'
  },
  tabIconActive: {
    color: palette.ink
  },
  tabLabel: {
    color: palette.chalk,
    fontSize: 12,
    fontWeight: '800',
    marginTop: 3
  },
  tabLabelActive: {
    color: palette.ink
  },
  chipScroll: {
    marginBottom: 4
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 4,
    paddingRight: 8
  },
  filterChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CFC2AF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: 'rgba(255,255,255,0.82)'
  },
  filterChipActive: {
    backgroundColor: palette.ink,
    borderColor: palette.ink
  },
  filterChipText: {
    color: palette.stone,
    fontWeight: '900',
    fontSize: 13
  },
  filterChipTextActive: {
    color: palette.chalk
  },
  gymAccordion: {
    gap: 10,
    marginBottom: 4
  },
  gymBrandBlock: {
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E1D8C8',
    backgroundColor: 'rgba(255,255,255,0.82)'
  },
  gymBrandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10
  },
  gymBrandHeaderSelected: {
    backgroundColor: 'rgba(212,255,95,0.22)'
  },
  gymBrandHeaderText: {
    flex: 1,
    minWidth: 0
  },
  gymBrandTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: palette.ink
  },
  gymBrandTitleSelected: {
    color: palette.ink
  },
  gymBrandCollapsedBranch: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '700',
    color: palette.clay
  },
  gymBrandChevron: {
    fontSize: 12,
    fontWeight: '900',
    color: palette.stone,
    width: 22,
    textAlign: 'center'
  },
  gymBrandSingleHint: {
    fontSize: 12,
    fontWeight: '800',
    color: palette.stone
  },
  gymBrandSingleHintOn: {
    color: palette.moss
  },
  gymBranchWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 12,
    paddingTop: 2
  },
  gymBranchChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CFC2AF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(255,255,255,0.96)',
    maxWidth: '100%'
  },
  gymBranchChipActive: {
    backgroundColor: palette.ink,
    borderColor: palette.ink
  },
  gymBranchChipText: {
    color: palette.stone,
    fontWeight: '800',
    fontSize: 13,
    maxWidth: 200
  },
  gymBranchChipTextActive: {
    color: palette.chalk
  },
  gradePickerBlock: {
    marginBottom: 8
  },
  gradePickerWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  gradePickerChip: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CFC2AF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    minWidth: 52,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.82)'
  },
  gradePickerChipActive: {
    backgroundColor: palette.ink,
    borderColor: palette.ink
  },
  gradePickerChipText: {
    color: palette.stone,
    fontWeight: '900',
    fontSize: 15
  },
  gradePickerChipTextActive: {
    color: palette.chalk
  },
  gradePickerFootnote: {
    marginTop: 10,
    color: palette.stone,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600'
  },
  routePickCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E1D8C8',
    marginBottom: 10,
    overflow: 'hidden'
  },
  routePickCardActive: {
    borderColor: palette.clay,
    borderWidth: 2
  },
  routePickStripe: {
    width: 14,
    alignSelf: 'stretch'
  },
  routePickBody: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12
  },
  routePickName: {
    fontSize: 17,
    fontWeight: '900',
    color: palette.ink
  },
  fieldBlock: {
    marginTop: 14
  },
  fieldLabel: {
    color: palette.ink,
    fontWeight: '900',
    marginBottom: 8
  },
  textField: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E1D8C8',
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: palette.ink,
    fontWeight: '700'
  },
  switchRow: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E1D8C8',
    padding: 14
  },
  switchCopy: {
    flex: 1
  },
  switchTitle: {
    color: palette.ink,
    fontWeight: '900',
    marginBottom: 4
  },
  secondaryActionFull: {
    marginTop: 12,
    backgroundColor: palette.ink,
    borderRadius: 14,
    paddingVertical: 10,
    alignItems: 'center'
  },
  communityCard: {
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderWidth: 1,
    borderColor: '#E1D8C8',
    borderRadius: 22,
    padding: 10,
    marginBottom: 12,
    flexDirection: 'row'
  },
  communityMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
    flexWrap: 'wrap'
  },
  communityStat: {
    color: palette.stone,
    fontWeight: '800',
    fontSize: 13
  },
  communityDetailShell: {
    flex: 1,
    width: '100%'
  },
  communityDetailBack: {
    marginBottom: 12,
    alignSelf: 'flex-start'
  },
  communityDetailBackText: {
    color: palette.moss,
    fontWeight: '900',
    fontSize: 15
  },
  communityDetailVideo: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#1B1A18',
    borderRadius: 18,
    marginBottom: 16
  },
  communityDetailTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: palette.ink,
    marginBottom: 8
  },
  communityDetailMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 10,
    marginBottom: 8,
    flexWrap: 'wrap'
  },
  communityDetailCommentsTitle: {
    marginTop: 20,
    marginBottom: 10
  },
  communityCommentCard: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E1D8C8',
    padding: 12,
    marginBottom: 8
  },
  communityCommentAuthor: {
    fontWeight: '900',
    color: palette.ink,
    marginBottom: 6,
    fontSize: 14
  },
  communityCommentBody: {
    color: palette.stone,
    lineHeight: 20,
    fontSize: 14
  },
  communityCommentComposer: {
    marginTop: 16,
    gap: 10
  },
  communityCommentInput: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E1D8C8',
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: palette.ink,
    minHeight: 44,
    textAlignVertical: 'top'
  },
  communityCommentSend: {
    alignSelf: 'flex-end',
    backgroundColor: palette.clay,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 14
  },
  communityCommentSendText: {
    color: palette.chalk,
    fontWeight: '900',
    fontSize: 15
  },
  messagesShell: {
    paddingBottom: 8
  },
  messagesTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10
  },
  messagesScreenTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: palette.ink,
    letterSpacing: -0.6
  },
  messagesTopAction: {
    fontSize: 14,
    fontWeight: '800',
    color: palette.stone
  },
  messagesActionBadgeCorner: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    backgroundColor: palette.ink,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1
  },
  messagesActionBadgeCornerText: {
    color: palette.chalk,
    fontSize: 10,
    fontWeight: '900'
  },
  messagesInteractionEyebrow: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
    color: palette.stone,
    marginBottom: 10
  },
  messagesActionButtonRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 6
  },
  messagesActionBtn: {
    flex: 1,
    minWidth: 0,
    borderRadius: 16,
    borderWidth: 2,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 92
  },
  messagesActionBtnTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: palette.ink,
    textAlign: 'center'
  },
  messagesActionBtnSub: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: '700',
    color: palette.stone,
    textAlign: 'center',
    lineHeight: 15
  },
  messagesDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E2D8CA',
    marginVertical: 10
  },
  messagesSectionHead: {
    fontSize: 15,
    fontWeight: '900',
    color: palette.stone,
    marginBottom: 8
  },
  messagesDmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E4DBCC'
  },
  messagesAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(27,26,24,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12
  },
  messagesAvatarText: {
    fontSize: 19,
    fontWeight: '900',
    color: palette.ink
  },
  messagesDmMid: {
    flex: 1,
    minWidth: 0
  },
  messagesDmName: {
    fontSize: 16,
    fontWeight: '900',
    color: palette.ink,
    marginBottom: 4
  },
  messagesDmPreview: {
    fontSize: 14,
    color: palette.stone,
    fontWeight: '600'
  },
  messagesDmRight: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    minWidth: 52,
    marginLeft: 8
  },
  messagesDmTime: {
    fontSize: 12,
    color: palette.stone,
    fontWeight: '600',
    marginBottom: 4
  },
  messagesUnreadPill: {
    minWidth: 20,
    paddingHorizontal: 6,
    minHeight: 20,
    borderRadius: 10,
    backgroundColor: palette.xhsRed,
    alignItems: 'center',
    justifyContent: 'center'
  },
  messagesUnreadText: {
    color: palette.chalk,
    fontSize: 11,
    fontWeight: '900'
  }
});
