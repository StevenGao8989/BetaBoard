/** 深圳室内攀岩/抱石馆（名称整理自公开攻略与地图检索，开业状态可能变化，发布前请以门店为准） */
const gyms = [
  {
    id: 'gym-sz-banana-lingzhan',
    name: '香蕉攀岩（福田领展中心店）',
    city: '深圳',
    distanceKm: 3.2,
    status: 'open',
    activeRoutes: 42,
    officialBetaRoutes: 14
  },
  {
    id: 'gym-sz-banana-incity',
    name: '香蕉攀岩（福田 iN 城市广场店）',
    city: '深圳',
    distanceKm: 4.1,
    status: 'open',
    activeRoutes: 38,
    officialBetaRoutes: 11
  },
  {
    id: 'gym-sz-banana-houhai',
    name: '香蕉攀岩（南山后海汇店）',
    city: '深圳',
    distanceKm: 5.6,
    status: 'open',
    activeRoutes: 45,
    officialBetaRoutes: 15
  },
  {
    id: 'gym-sz-banana-baoan',
    name: '香蕉攀岩（宝安中心店）',
    city: '深圳',
    distanceKm: 8.3,
    status: 'open',
    activeRoutes: 40,
    officialBetaRoutes: 12
  },
  {
    id: 'gym-sz-banana-wanda',
    name: '香蕉攀岩（龙岗万达店）',
    city: '深圳',
    distanceKm: 12.4,
    status: 'open',
    activeRoutes: 35,
    officialBetaRoutes: 10
  },
  {
    id: 'gym-sz-lantian-luohu',
    name: '蓝天攀岩（罗湖体育馆店）',
    city: '深圳',
    distanceKm: 6.0,
    status: 'open',
    activeRoutes: 28,
    officialBetaRoutes: 9
  },
  {
    id: 'gym-sz-lantian-nanshan',
    name: '蓝天攀岩（南山华瀚科技园店）',
    city: '深圳',
    distanceKm: 7.2,
    status: 'open',
    activeRoutes: 26,
    officialBetaRoutes: 8
  },
  {
    id: 'gym-sz-allez',
    name: 'Allez 阿叻室内攀岩馆',
    city: '深圳',
    distanceKm: 5.5,
    status: 'open',
    activeRoutes: 18,
    officialBetaRoutes: 6
  },
  {
    id: 'gym-sz-shanzhidian',
    name: '山之巅攀岩（宝能太古城店）',
    city: '深圳',
    distanceKm: 9.1,
    status: 'open',
    activeRoutes: 22,
    officialBetaRoutes: 7
  },
  {
    id: 'gym-sz-nerdcave',
    name: 'Nerd·Cave 抱石馆（南山店）',
    city: '深圳',
    distanceKm: 4.8,
    status: 'open',
    activeRoutes: 24,
    officialBetaRoutes: 8
  },
  {
    id: 'gym-sz-upper',
    name: 'Upper Climbing Gym（华侨城店）',
    city: '深圳',
    distanceKm: 6.7,
    status: 'open',
    activeRoutes: 20,
    officialBetaRoutes: 7
  },
  {
    id: 'gym-sz-xingdongli',
    name: '形动力跑酷·攀岩（龙岗金基吉祥广场店）',
    city: '深圳',
    distanceKm: 14.2,
    status: 'open',
    activeRoutes: 16,
    officialBetaRoutes: 5
  },
  {
    id: 'gym-sz-xintiao',
    name: '心跳顽家超级运动世界（龙华店）',
    city: '深圳',
    distanceKm: 11.0,
    status: 'open',
    activeRoutes: 14,
    officialBetaRoutes: 4
  },
  {
    id: 'gym-sz-quye',
    name: '趣野攀岩',
    city: '深圳',
    distanceKm: 5.9,
    status: 'open',
    activeRoutes: 30,
    officialBetaRoutes: 10
  },
  {
    id: 'gym-sz-shandian',
    name: '闪电室内攀岩馆',
    city: '深圳',
    distanceKm: 6.3,
    status: 'open',
    activeRoutes: 19,
    officialBetaRoutes: 6
  },
  {
    id: 'gym-sz-bosheng',
    name: '博昇攀岩（蛇口店）',
    city: '深圳',
    distanceKm: 10.5,
    status: 'open',
    activeRoutes: 21,
    officialBetaRoutes: 7
  },
  {
    id: 'gym-sz-niduyoujia',
    name: '呢度有家攀岩馆（皇岗店）',
    city: '深圳',
    distanceKm: 4.4,
    status: 'open',
    activeRoutes: 17,
    officialBetaRoutes: 5
  },
  {
    id: 'gym-sz-yanwu',
    name: '岩舞空间攀岩（深圳）',
    city: '深圳',
    distanceKm: 7.8,
    status: 'open',
    activeRoutes: 25,
    officialBetaRoutes: 8
  },
  {
    id: 'gym-sz-zhengyan',
    name: '征岩攀岩',
    city: '深圳',
    distanceKm: 6.5,
    status: 'open',
    activeRoutes: 20,
    officialBetaRoutes: 6
  }
];

const routes = [
  {
    id: 'route-r1',
    versionId: 'rv-r1-2026w18',
    gymId: 'gym-sz-banana-lingzhan',
    gym: '香蕉攀岩（福田领展中心店）',
    name: '黑曜石侧压',
    grade: 'V4',
    wall: '月亮墙 A 区',
    color: '#111111',
    betaCount: 8,
    reviewCount: 24,
    officialBeta: '教练标准 Beta 01',
    tags: ['脚法', '静态', '核心'],
    angle: '15° slab',
    finishRate: '42%',
    holdTone: '黑点线',
    aiComparable: true
  },
  {
    id: 'route-r2',
    versionId: 'rv-r2-2026w18',
    gymId: 'gym-sz-nerdcave',
    gym: 'Nerd·Cave 抱石馆（南山店）',
    name: '青苔 Dyno',
    grade: 'V3',
    wall: '主墙 B 区',
    color: '#0E8A63',
    betaCount: 5,
    reviewCount: 17,
    officialBeta: '动态 Beta 推荐',
    tags: ['动态', '协调', '起跳'],
    angle: '5° vert',
    finishRate: '58%',
    holdTone: '绿点线',
    aiComparable: true
  },
  {
    id: 'route-r3',
    versionId: 'rv-r3-2026w18',
    gymId: 'gym-sz-banana-houhai',
    gym: '香蕉攀岩（南山后海汇店）',
    name: '红点屋檐',
    grade: 'V5',
    wall: '屋檐区',
    color: '#D84C37',
    betaCount: 11,
    reviewCount: 31,
    officialBeta: '高质量对比 Beta',
    tags: ['力量', '脚跟', '耐力'],
    angle: '30° cave',
    finishRate: '29%',
    holdTone: '红点线',
    aiComparable: true
  }
];

const routeVideos = {
  'route-r1': [
    {
      id: 'video-b1',
      title: '170cm 静态解法',
      author: 'Ming',
      duration: '0:42',
      style: '静态',
      official: true,
      aiSource: true,
      heightBand: '170-180cm',
      completed: true
    },
    {
      id: 'video-b2',
      title: '短身高脚法版',
      author: 'Rae',
      duration: '0:38',
      style: '脚法',
      official: false,
      aiSource: true,
      heightBand: '160-170cm',
      completed: true
    },
    {
      id: 'video-b3',
      title: '力量流快速过',
      author: 'Stone',
      duration: '0:31',
      style: '力量',
      official: false,
      aiSource: false,
      heightBand: '175-185cm',
      completed: true
    }
  ],
  'route-r2': [
    {
      id: 'video-b4',
      title: '一步起跳节奏版',
      author: 'Luna',
      duration: '0:29',
      style: '动态',
      official: true,
      aiSource: true,
      heightBand: '165-175cm',
      completed: true
    },
    {
      id: 'video-b5',
      title: '双脚预摆版',
      author: 'Chen',
      duration: '0:34',
      style: '协调',
      official: false,
      aiSource: false,
      heightBand: '170-180cm',
      completed: true
    }
  ],
  'route-r3': [
    {
      id: 'video-b6',
      title: '脚跟锁定过屋檐',
      author: 'Aki',
      duration: '0:46',
      style: '脚跟',
      official: true,
      aiSource: true,
      heightBand: '170-180cm',
      completed: true
    },
    {
      id: 'video-b7',
      title: '强锁肩慢节奏版',
      author: 'K',
      duration: '0:52',
      style: '力量',
      official: false,
      aiSource: true,
      heightBand: '175-185cm',
      completed: true
    }
  ]
};

/** 演示用公开短视频（各卡片共用；正式环境应使用每条内容的独立 playbackUrl） */
const SAMPLE_PLAYBACK_URL =
  'https://storage.googleapis.com/exoplayer-test-media-1/mp4/sample_small_mp4.mp4';

const communityVideos = [
  {
    id: 'community-1',
    gymId: 'gym-sz-banana-lingzhan',
    routeId: 'route-r1',
    routeName: '黑曜石侧压',
    gymName: '香蕉攀岩（福田领展中心店）',
    author: 'Ming',
    authorLevel: 'V5',
    title: '静态控髋版 Beta',
    duration: '0:42',
    grade: 'V4',
    style: '静态',
    heightBand: '170-180cm',
    likes: 84,
    comments: 3,
    official: true,
    playbackUrl: SAMPLE_PLAYBACK_URL
  },
  {
    id: 'community-2',
    gymId: 'gym-sz-nerdcave',
    routeId: 'route-r2',
    routeName: '青苔 Dyno',
    gymName: 'Nerd·Cave 抱石馆（南山店）',
    author: 'Rae',
    authorLevel: 'V3',
    title: '小个子预摆起跳',
    duration: '0:38',
    grade: 'V3',
    style: '协调',
    heightBand: '160-170cm',
    likes: 56,
    comments: 2,
    official: false,
    playbackUrl: SAMPLE_PLAYBACK_URL
  },
  {
    id: 'community-3',
    gymId: 'gym-sz-banana-houhai',
    routeId: 'route-r3',
    routeName: '红点屋檐',
    gymName: '香蕉攀岩（南山后海汇店）',
    author: 'Aki',
    authorLevel: 'V6',
    title: '脚跟锁定过屋檐',
    duration: '0:46',
    grade: 'V5',
    style: '脚跟',
    heightBand: '170-180cm',
    likes: 132,
    comments: 2,
    official: true,
    playbackUrl: SAMPLE_PLAYBACK_URL
  },
  {
    id: 'community-4',
    gymId: 'gym-sz-banana-houhai',
    routeId: 'route-r3',
    routeName: '红点屋檐',
    gymName: '香蕉攀岩（南山后海汇店）',
    author: 'Stone',
    authorLevel: 'V5',
    title: '力量流快节奏过点',
    duration: '0:35',
    grade: 'V5',
    style: '力量',
    heightBand: '175-185cm',
    likes: 67,
    comments: 2,
    official: false,
    playbackUrl: SAMPLE_PLAYBACK_URL
  }
];

const routeReports = {
  'route-r1': {
    routeId: 'route-r1',
    comparisonBetaId: 'video-b1',
    reportStatus: 'completed',
    modelVersion: 'bb-review-v0.3',
    summary: '你的中段失误主要来自右脚支撑建立不足，导致左手启动过早、身体摆动增加。',
    phases: [
      { key: 'start', label: '起手', timeRange: '00:00-00:10', note: '进入线路稳定，节奏正常。' },
      { key: 'middle', label: '中段', timeRange: '00:11-00:23', note: '核心问题集中在中段右脚建立与上肢发力顺序。' },
      { key: 'top', label: '顶部', timeRange: '00:24-00:34', note: '顶部出现一次额外停顿，但影响小于中段问题。' }
    ],
    issues: [
      {
        id: 'issue-1',
        time: '00:12',
        title: '右脚点使用不足',
        severity: '中',
        confidence: 0.81,
        detail: '中段移动前右脚没有建立支撑，重心向外侧偏移。'
      },
      {
        id: 'issue-2',
        time: '00:18',
        title: '上肢拉力过早介入',
        severity: '高',
        confidence: 0.88,
        detail: '左手发力早于脚点稳定，导致身体摆动变大。'
      },
      {
        id: 'issue-3',
        time: '00:26',
        title: '顶部节奏停顿',
        severity: '低',
        confidence: 0.64,
        detail: '顶部换手前停顿较长，可以提前观察终点位置。'
      }
    ],
    timeline: [
      { time: '00:12', event: '右脚未完全建立', type: 'footwork' },
      { time: '00:18', event: '左手提前启动，摆动峰值出现', type: 'timing' },
      { time: '00:26', event: '顶部观察停顿', type: 'rhythm' }
    ],
    suggestions: [
      '到达中段大点前先踩实右脚，再移动左手。',
      '复爬时把注意力放在 00:12 到 00:18 的发力顺序。',
      '顶部换手前提前确认终点方向，减少停顿。'
    ],
    betaComparison: {
      betaTitle: '170cm 静态解法',
      differenceSummary: '标准 Beta 在 00:17 前已经完成右脚建立，而你的动作在 00:18 仍处于悬空过渡状态。',
      metrics: [
        { label: '摆动峰值', user: '18°', beta: '9°' },
        { label: '中段停顿', user: '1.2s', beta: '0.4s' },
        { label: '右脚建立时间', user: '延后 0.7s', beta: '基准' }
      ]
    }
  },
  'route-r2': {
    routeId: 'route-r2',
    comparisonBetaId: 'video-b4',
    reportStatus: 'completed',
    modelVersion: 'bb-review-v0.3',
    summary: '起跳前预摆不足，导致你在接点时高度略低，但整体节奏接近标准 Beta。',
    phases: [
      { key: 'start', label: '起手', timeRange: '00:00-00:08', note: '起手稳定。' },
      { key: 'middle', label: '中段', timeRange: '00:09-00:19', note: '起跳与接点时序是主要差异。' },
      { key: 'top', label: '顶部', timeRange: '00:20-00:28', note: '收尾动作干净。' }
    ],
    issues: [
      {
        id: 'issue-4',
        time: '00:11',
        title: '预摆幅度不足',
        severity: '中',
        confidence: 0.78,
        detail: '起跳前髋部后摆不足，导致接点高度偏低。'
      }
    ],
    timeline: [{ time: '00:11', event: '起跳预摆偏小', type: 'timing' }],
    suggestions: ['起跳前允许更明显的后摆，再快速送髋。'],
    betaComparison: {
      betaTitle: '一步起跳节奏版',
      differenceSummary: '你的整体节奏接近标准 Beta，但起跳瞬间的预摆幅度略小。',
      metrics: [{ label: '起跳高度', user: '低 6cm', beta: '基准' }]
    }
  },
  'route-r3': {
    routeId: 'route-r3',
    comparisonBetaId: 'video-b6',
    reportStatus: 'processing',
    modelVersion: 'bb-review-v0.3',
    summary: '正在抽帧与对比标准 Beta，预计 40 秒内生成完整复盘。',
    phases: [],
    issues: [],
    timeline: [],
    suggestions: [],
    betaComparison: {
      betaTitle: '脚跟锁定过屋檐',
      differenceSummary: '分析任务进行中。',
      metrics: []
    }
  }
};

const me = {
  user: {
    id: 'user-song',
    name: 'Song',
    level: 'V4 进行中',
    focus: '本周重点：动态起跳、脚点建立、屋檐核心稳定。'
  },
  summary: {
    analyses: 6,
    completionDelta: '+30%',
    swingDelta: '-18%'
  },
  recentReviews: [
    {
      id: 'recent-1',
      routeId: 'route-r1',
      title: '黑曜石侧压 · 静态 Beta',
      subtitle: '上传 1 条 · 收藏线路 · 本周完攀 2 次'
    },
    {
      id: 'recent-2',
      routeId: 'route-r3',
      title: '红点屋檐 · 屋檐 Beta',
      subtitle: '收藏线路 · 待复攀 · 脚跟发力练习中'
    }
  ]
};

function buildHome() {
  return {
    hero: {
      trainingRoutesToday: 7,
      pendingReviews: 2,
      completionGain: '+18%'
    },
    nearestGym: gyms[0],
    featuredRoutes: routes,
    recommendedReview: {
      routeId: 'route-r2',
      title: '青苔 Dyno · 热门 Beta 解法',
      subtitle: '本周多人上传 · 动态起跳与预摆节奏讨论最多。'
    }
  };
}

module.exports = {
  gyms,
  routes,
  routeVideos,
  communityVideos,
  routeReports,
  me,
  buildHome
};
