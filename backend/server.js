const http = require('http');
const { URL } = require('url');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const {
  gyms,
  routes,
  routeVideos: seedRouteVideos,
  communityVideos: seedCommunityVideos,
  routeReports,
  me,
  buildHome
} = require('./data');
const { getOssClient, presignPut } = require('./oss');

const port = process.env.PORT || 4000;
const reviewJobs = new Map();
let jobCounter = 1;

let routeVideosStore = clone(seedRouteVideos);
let communityFeed = clone(seedCommunityVideos);
let publishCounter = 1;
let commentCounter = 1;

function seedCommunityComments() {
  const m = new Map();
  m.set('community-1', [
    {
      id: 'seed-c1',
      author: '阿杰',
      body: '这段静态控制太强了，髋摆得很干净。',
      createdAt: '2026-04-28T08:00:00.000Z'
    },
    {
      id: 'seed-c2',
      author: '豆豆',
      body: '马克，下次去福田一起爬这条。',
      createdAt: '2026-04-29T12:30:00.000Z'
    },
    {
      id: 'seed-c3',
      author: 'K',
      body: '起步重心可以再低一点会更稳。',
      createdAt: '2026-04-30T09:15:00.000Z'
    }
  ]);
  m.set('community-2', [
    {
      id: 'seed-d1',
      author: 'Luna',
      body: '预摆节奏学到了。',
      createdAt: '2026-04-27T10:00:00.000Z'
    },
    {
      id: 'seed-d2',
      author: '小陈',
      body: '小个子友好版本👍',
      createdAt: '2026-04-28T11:00:00.000Z'
    }
  ]);
  m.set('community-3', [
    {
      id: 'seed-e1',
      author: '屋檐练习生',
      body: '脚跟发力教科书。',
      createdAt: '2026-04-26T14:00:00.000Z'
    },
    {
      id: 'seed-e2',
      author: '路人甲',
      body: '同款馆，下周试试。',
      createdAt: '2026-04-27T16:20:00.000Z'
    }
  ]);
  m.set('community-4', [
    {
      id: 'seed-f1',
      author: '力量党',
      body: '这一段踩点太脆了。',
      createdAt: '2026-04-25T18:00:00.000Z'
    },
    {
      id: 'seed-f2',
      author: 'Beta 猎人',
      body: '节奏感无敌。',
      createdAt: '2026-04-26T09:30:00.000Z'
    }
  ]);
  return m;
}

const communityComments = seedCommunityComments();

function getCommunityVideoDetail(id) {
  const item = communityFeed.find(v => v.id === id);
  if (!item) {
    return null;
  }
  const comments = clone(communityComments.get(id) || []);
  return { ...clone(item), comments };
}

const uploadSessions = new Map();
const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_BYTES || 600 * 1024 * 1024);
const LOCAL_UPLOAD_DIR = path.join(__dirname, 'uploads');

function sanitizeFilename(name) {
  const base = typeof name === 'string' ? path.basename(name) : 'clip.mp4';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
  return cleaned || 'clip.mp4';
}

function formatDurationMs(ms) {
  if (ms == null || Number.isNaN(Number(ms))) {
    return '0:00';
  }

  const totalSec = Math.max(0, Math.round(Number(ms) / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function readRawBody(req, limitBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    req.on('data', chunk => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new Error('payload too large'));
        return;
      }

      chunks.push(chunk);
    });

    req.on('end', () => {
      resolve(Buffer.concat(chunks));
    });

    req.on('error', reject);
  });
}

function newUploadSessionId() {
  return `ups-${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}`;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(payload));
}

function notFound(res) {
  sendJson(res, 404, { error: 'Not Found' });
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';

    req.on('data', chunk => {
      raw += chunk;
    });

    req.on('end', () => {
      if (!raw) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(error);
      }
    });

    req.on('error', reject);
  });
}

function getRoute(routeId) {
  return routes.find(item => item.id === routeId);
}

function getRouteReport(routeId) {
  return routeReports[routeId] ? clone(routeReports[routeId]) : null;
}

function getLatestRouteJob(routeId) {
  let latestJob = null;

  for (const job of reviewJobs.values()) {
    if (job.routeId !== routeId) {
      continue;
    }

    if (!latestJob || job.createdAt > latestJob.createdAt) {
      latestJob = job;
    }
  }

  return latestJob;
}

function materializeJobPayload(job) {
  return {
    jobId: job.jobId,
    routeId: job.routeId,
    routeVersionId: job.routeVersionId,
    uploadType: job.uploadType,
    status: job.status,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    uploadProgress: job.uploadProgress,
    stageLabel: job.stageLabel,
    report: clone(job.report)
  };
}

function createCompletedReport(route, template, startedAt) {
  const report = template || {
    routeId: route.id,
    comparisonBetaId: null,
    modelVersion: 'bb-review-v0.3',
    summary: '',
    phases: [],
    issues: [],
    timeline: [],
    suggestions: [],
    betaComparison: {
      betaTitle: '暂无标准 Beta',
      differenceSummary: '当前线路还没有可用于对比的标准 Beta。',
      metrics: []
    }
  };

  const completed = clone(report);
  completed.reportStatus = 'completed';
  completed.generatedAt = new Date().toISOString();
  completed.summary = `${route.name} 的复盘已完成。${report.summary || ''}`.trim();
  completed.timeline = [
    ...(report.timeline || []),
    { time: 'done', event: '结构化报告已生成', type: 'system' }
  ];
  completed.suggestions = (report.suggestions || []).length
    ? report.suggestions
    : ['建议补充一次相同拍摄角度的复爬视频，以便进行更稳定的节奏对比。'];
  completed.jobMeta = {
    elapsedSeconds: Math.max(1, Math.round((Date.now() - startedAt) / 1000)),
    source: 'simulated-upload-flow'
  };
  return completed;
}

function createProcessingReport(route) {
  return {
    routeId: route.id,
    comparisonBetaId: null,
    reportStatus: 'processing',
    modelVersion: 'bb-review-v0.3',
    summary: `正在分析 ${route.name}，系统已开始抽帧、识别关键点并匹配标准 Beta。`,
    phases: [],
    issues: [],
    timeline: [],
    suggestions: [],
    betaComparison: {
      betaTitle: route.officialBeta,
      differenceSummary: '分析进行中。',
      metrics: []
    }
  };
}

function scheduleReviewJob(job) {
  setTimeout(() => {
    const current = reviewJobs.get(job.jobId);
    if (!current || current.status !== 'uploaded') {
      return;
    }

    current.status = 'processing';
    current.updatedAt = new Date().toISOString();
    current.uploadProgress = 55;
    current.stageLabel = 'AI 正在抽帧并与标准 Beta 对比';
    current.report = createProcessingReport(getRoute(current.routeId));
  }, 1800);

  setTimeout(() => {
    const current = reviewJobs.get(job.jobId);
    if (!current || current.status === 'completed') {
      return;
    }

    const route = getRoute(current.routeId);
    const template = getRouteReport(current.routeId);
    current.status = 'completed';
    current.updatedAt = new Date().toISOString();
    current.uploadProgress = 100;
    current.stageLabel = '结构化 AI 复盘已完成';
    current.report = createCompletedReport(route, template, current.createdAtMs);
  }, 5200);
}

function appendPublishedBeta(route, payload) {
  const videoId = `video-pub-${publishCounter++}`;
  const title =
    typeof payload.title === 'string' && payload.title.trim()
      ? payload.title.trim()
      : `${route.name} · 社区分享`;

  const durationLabel = formatDurationMs(payload.durationMs);

  const video = {
    id: videoId,
    title,
    author: me.user.name,
    duration: durationLabel,
    style: route.tags[0] || '综合',
    official: false,
    aiSource: false,
    heightBand: '—',
    completed: true,
    storageKey: payload.storageKey || null,
    uploadSessionId: payload.uploadSessionId || null
  };

  if (!routeVideosStore[route.id]) {
    routeVideosStore[route.id] = [];
  }

  routeVideosStore[route.id].unshift(video);

  communityFeed.unshift({
    id: `community-${videoId}`,
    gymId: route.gymId,
    routeId: route.id,
    routeName: route.name,
    gymName: route.gym,
    author: me.user.name,
    authorLevel: me.user.level,
    title,
    duration: durationLabel,
    grade: route.grade,
    style: video.style,
    heightBand: video.heightBand,
    likes: 0,
    comments: 0,
    official: false,
    storageKey: payload.storageKey || null,
    playbackUrl: null
  });
  communityComments.set(`community-${videoId}`, []);
}

/** 岩馆无线路档案或与所选难度无匹配线路时，仅按岩馆+难度入库社区流 */
function appendPublishedWithoutRoute(gym, grade, payload) {
  const videoId = `video-pub-${publishCounter++}`;
  const title =
    typeof payload.title === 'string' && payload.title.trim()
      ? payload.title.trim()
      : `${grade} · ${gym.name}`;

  const durationLabel = formatDurationMs(payload.durationMs);

  const styleTag = '综合';
  const feedId = `community-${videoId}`;

  communityFeed.unshift({
    id: feedId,
    gymId: gym.id,
    routeId: null,
    routeName: '未建档线路',
    gymName: gym.name,
    author: me.user.name,
    authorLevel: me.user.level,
    title,
    duration: durationLabel,
    grade,
    style: styleTag,
    heightBand: '—',
    likes: 0,
    comments: 0,
    official: false,
    storageKey: payload.storageKey || null,
    playbackUrl: null
  });
  communityComments.set(feedId, []);
}

function filterCommunityFeed({ gymId, grade }) {
  let list = communityFeed;
  if (gymId) {
    list = list.filter(item => item.gymId === gymId);
  }

  if (grade) {
    list = list.filter(item => item.grade === grade);
  }

  return list;
}

function createReviewJob(payload) {
  const route = getRoute(payload.routeId);
  if (!route) {
    return null;
  }

  const jobId = `job-review-${jobCounter++}`;
  const createdAt = new Date().toISOString();
  const job = {
    jobId,
    routeId: route.id,
    routeVersionId: payload.routeVersionId || route.versionId,
    uploadType: payload.uploadType || 'review',
    status: 'uploaded',
    createdAt,
    createdAtMs: Date.now(),
    updatedAt: createdAt,
    uploadProgress: 15,
    stageLabel: '视频已上传，等待进入 AI 队列',
    report: {
      routeId: route.id,
      comparisonBetaId: null,
      reportStatus: 'uploaded',
      modelVersion: 'bb-review-v0.3',
      summary: `你刚上传了 ${route.name} 的训练视频，系统已记录线路版本并准备启动 AI 分析。`,
      phases: [],
      issues: [],
      timeline: [{ time: 'now', event: '视频上传完成，等待排队', type: 'system' }],
      suggestions: [],
      betaComparison: {
        betaTitle: route.officialBeta,
        differenceSummary: '视频刚上传，尚未进入对比阶段。',
        metrics: []
      }
    }
  };

  reviewJobs.set(jobId, job);
  scheduleReviewJob(job);
  return materializeJobPayload(job);
}

function validateAndConsumeUploadSession(payload) {
  const uploadSessionId = payload.uploadSessionId;
  const storageKey = payload.storageKey;

  if (!uploadSessionId || !storageKey) {
    return { ok: false, status: 400, error: 'uploadSessionId and storageKey are required' };
  }

  const session = uploadSessions.get(uploadSessionId);
  if (!session || session.storageKey !== storageKey) {
    return { ok: false, status: 400, error: 'Invalid upload session' };
  }

  if (session.consumed) {
    return { ok: false, status: 400, error: 'Upload session already used' };
  }

  if (!session.uploaded) {
    return { ok: false, status: 400, error: 'Video upload not finished' };
  }

  session.consumed = true;
  return { ok: true, session };
}

const server = http.createServer(async (req, res) => {
  if (!req.url) {
    return notFound(res);
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  const putMatch = pathname.match(/^\/api\/uploads\/local-blob\/([^/]+)$/);
  if (req.method === 'PUT' && putMatch) {
    const uploadSessionId = putMatch[1];
    const session = uploadSessions.get(uploadSessionId);
    if (!session || session.provider !== 'local') {
      return sendJson(res, 404, { error: 'Unknown upload session' });
    }

    if (session.uploaded) {
      return sendJson(res, 409, { error: 'Already uploaded' });
    }

    try {
      const buf = await readRawBody(req, MAX_UPLOAD_BYTES);
      fs.mkdirSync(LOCAL_UPLOAD_DIR, { recursive: true });
      const safeKey = session.storageKey.replace(/\//g, '_');
      const filepath = path.join(LOCAL_UPLOAD_DIR, `${uploadSessionId}-${safeKey}`);
      fs.writeFileSync(filepath, buf);
      session.uploaded = true;
      session.localPath = filepath;
      session.bytes = buf.length;
      return sendJson(res, 200, { ok: true, bytes: buf.length });
    } catch (error) {
      if (error.message === 'payload too large') {
        return sendJson(res, 413, { error: 'Video too large' });
      }

      return sendJson(res, 500, { error: 'Upload failed' });
    }
  }

  if (req.method === 'GET') {
    if (pathname === '/health') {
      return sendJson(res, 200, { status: 'ok', service: 'betaboard-backend' });
    }

    if (pathname === '/api/home') {
      return sendJson(res, 200, buildHome());
    }

    if (pathname === '/api/gyms') {
      return sendJson(res, 200, gyms);
    }

    if (pathname === '/api/routes') {
      return sendJson(res, 200, routes);
    }

    if (pathname === '/api/me') {
      return sendJson(res, 200, me);
    }

    const routeMatch = pathname.match(/^\/api\/routes\/([^/]+)$/);
    if (routeMatch) {
      const route = getRoute(routeMatch[1]);
      return route ? sendJson(res, 200, route) : notFound(res);
    }

    const videosMatch = pathname.match(/^\/api\/routes\/([^/]+)\/videos$/);
    if (videosMatch) {
      const videos = routeVideosStore[videosMatch[1]];
      return videos ? sendJson(res, 200, videos) : notFound(res);
    }

    if (pathname === '/api/community/videos') {
      const gymId = url.searchParams.get('gymId') || '';
      const grade = url.searchParams.get('grade') || '';
      return sendJson(res, 200, filterCommunityFeed({ gymId, grade }));
    }

    const communityDetailMatch = pathname.match(/^\/api\/community\/videos\/([^/]+)$/);
    if (communityDetailMatch) {
      const detail = getCommunityVideoDetail(communityDetailMatch[1]);
      return detail ? sendJson(res, 200, detail) : notFound(res);
    }

    const reportMatch = pathname.match(/^\/api\/routes\/([^/]+)\/review-report$/);
    if (reportMatch) {
      const routeId = reportMatch[1];
      const latestJob = getLatestRouteJob(routeId);
      if (latestJob) {
        return sendJson(res, 200, clone(latestJob.report));
      }

      const report = getRouteReport(routeId);
      return report ? sendJson(res, 200, report) : notFound(res);
    }

    const jobMatch = pathname.match(/^\/api\/review-jobs\/([^/]+)$/);
    if (jobMatch) {
      const job = reviewJobs.get(jobMatch[1]);
      return job ? sendJson(res, 200, materializeJobPayload(job)) : notFound(res);
    }
  }

  if (req.method === 'POST') {
    const commentPostMatch = pathname.match(/^\/api\/community\/videos\/([^/]+)\/comments$/);
    if (commentPostMatch) {
      try {
        const videoItemId = commentPostMatch[1];
        const item = communityFeed.find(v => v.id === videoItemId);
        if (!item) {
          return notFound(res);
        }

        const payload = await parseBody(req);
        const text = typeof payload.body === 'string' ? payload.body.trim() : '';
        if (!text) {
          return sendJson(res, 400, { error: 'body is required' });
        }

        const commentId = `cmt-${commentCounter++}`;
        const row = {
          id: commentId,
          author: me.user.name,
          body: text,
          createdAt: new Date().toISOString()
        };
        const list = communityComments.get(videoItemId) || [];
        list.push(row);
        communityComments.set(videoItemId, list);
        item.comments = (item.comments || 0) + 1;

        return sendJson(res, 201, getCommunityVideoDetail(videoItemId));
      } catch (error) {
        return sendJson(res, 400, { error: 'Invalid JSON body' });
      }
    }

    if (pathname === '/api/uploads/review') {
      try {
        const payload = await parseBody(req);
        if (!payload.routeId) {
          return sendJson(res, 400, { error: 'routeId is required' });
        }

        const job = createReviewJob(payload);
        return job
          ? sendJson(res, 201, job)
          : sendJson(res, 404, { error: 'Route not found' });
      } catch (error) {
        return sendJson(res, 400, { error: 'Invalid JSON body' });
      }
    }

    if (pathname === '/api/uploads/oss-sign') {
      try {
        const payload = await parseBody(req);
        const filename = sanitizeFilename(payload.filename || 'video.mp4');
        const contentType =
          typeof payload.contentType === 'string' ? payload.contentType : 'video/mp4';
        const uploadSessionId = newUploadSessionId();
        const safeUser = String(me.user.id || 'anon').replace(/[^a-zA-Z0-9_-]/g, '');
        const storageKey = `videos/${safeUser}/${Date.now()}-${filename}`;

        const ossClient = getOssClient();
        if (ossClient) {
          const signed = presignPut(ossClient, storageKey, contentType);
          uploadSessions.set(uploadSessionId, {
            storageKey,
            provider: 'oss',
            uploaded: false,
            consumed: false,
            createdAt: new Date().toISOString(),
            contentType
          });

          return sendJson(res, 200, {
            provider: 'oss',
            uploadSessionId,
            storageKey,
            uploadUrl: signed.url,
            method: 'PUT',
            headers: signed.headers,
            expiresInSeconds: signed.expiresInSeconds
          });
        }

        fs.mkdirSync(LOCAL_UPLOAD_DIR, { recursive: true });
        uploadSessions.set(uploadSessionId, {
          storageKey,
          provider: 'local',
          uploaded: false,
          consumed: false,
          createdAt: new Date().toISOString(),
          contentType,
          localDir: LOCAL_UPLOAD_DIR
        });

        return sendJson(res, 200, {
          provider: 'local',
          uploadSessionId,
          storageKey,
          uploadPath: `/api/uploads/local-blob/${uploadSessionId}`,
          method: 'PUT',
          headers: {
            'Content-Type': contentType
          }
        });
      } catch (error) {
        return sendJson(res, 400, { error: 'Invalid JSON body' });
      }
    }

    if (pathname === '/api/uploads/complete') {
      try {
        const payload = await parseBody(req);
        const session = uploadSessions.get(payload.uploadSessionId);
        if (!session) {
          return sendJson(res, 404, { error: 'Unknown upload session' });
        }

        if (session.provider !== 'oss') {
          return sendJson(res, 400, { error: 'Invalid session type' });
        }

        if (session.consumed) {
          return sendJson(res, 400, { error: 'Session consumed' });
        }

        session.uploaded = true;
        session.markedCompleteAt = new Date().toISOString();
        return sendJson(res, 200, { ok: true });
      } catch (error) {
        return sendJson(res, 400, { error: 'Invalid JSON body' });
      }
    }

    if (pathname === '/api/uploads/publish') {
      try {
        const payload = await parseBody(req);

        let route = null;
        let gymAdhoc = null;

        if (payload.routeId) {
          route = getRoute(payload.routeId);
          if (!route) {
            return sendJson(res, 404, { error: 'Route not found' });
          }

          if (payload.gymId && payload.gymId !== route.gymId) {
            return sendJson(res, 400, { error: 'gymId does not match route' });
          }
        } else if (payload.gymId && typeof payload.grade === 'string') {
          const g = payload.grade.trim();
          const gradeOk = /^V([1-9]|10)$/.test(g);
          if (!gradeOk) {
            return sendJson(res, 400, { error: 'grade must be V1–V10 when routeId is omitted' });
          }

          gymAdhoc = gyms.find(x => x.id === payload.gymId);
          if (!gymAdhoc) {
            return sendJson(res, 404, { error: 'gym not found' });
          }
        } else {
          return sendJson(res, 400, { error: 'routeId or (gymId and grade) is required' });
        }

        const gate = validateAndConsumeUploadSession(payload);
        if (!gate.ok) {
          return sendJson(res, gate.status, { error: gate.error });
        }

        const uploadType = payload.uploadType === 'beta' ? 'beta' : 'review';
        const shareToCommunity = Boolean(payload.shareToCommunity);

        if (route) {
          if (uploadType === 'beta') {
            appendPublishedBeta(route, payload);
          }

          if (uploadType === 'review' && shareToCommunity) {
            appendPublishedBeta(route, {
              ...payload,
              title:
                payload.title ||
                `${route.name} · 训练复盘分享`
            });
          }

          let job = null;
          if (uploadType === 'review') {
            job = createReviewJob({
              routeId: route.id,
              routeVersionId: payload.routeVersionId || route.versionId,
              uploadType: 'review'
            });
          }

          return sendJson(res, 201, {
            ok: true,
            routeId: route.id,
            uploadType,
            addedToFeed: uploadType === 'beta' || shareToCommunity,
            reviewJob: job,
            storageKey: payload.storageKey
          });
        }

        if (uploadType !== 'beta') {
          return sendJson(res, 400, { error: 'review publish requires routeId' });
        }

        appendPublishedWithoutRoute(gymAdhoc, payload.grade.trim(), payload);

        return sendJson(res, 201, {
          ok: true,
          routeId: null,
          uploadType,
          addedToFeed: true,
          reviewJob: null,
          storageKey: payload.storageKey
        });
      } catch (error) {
        return sendJson(res, 400, { error: 'Invalid JSON body' });
      }
    }
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method Not Allowed' });
  }

  return notFound(res);
});

server.listen(port, () => {
  console.log(`BetaBoard backend listening on http://localhost:${port}`);
});
