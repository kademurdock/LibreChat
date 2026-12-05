const telemetry = require('./telemetry');
const fs = require('fs');
const path = require('path');
require('module-alias')({ base: path.resolve(__dirname, '..') });
const cors = require('cors');
const axios = require('axios');
const express = require('express');
const passport = require('passport');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const mongoSanitize = require('express-mongo-sanitize');
const { logger, runAsSystem } = require('@librechat/data-schemas');
const {
  isEnabled,
  publicHelp,
  apiNotFound,
  createMetrics,
  ErrorController,
  memoryDiagnostics,
  performStartupChecks,
  handleJsonParseError,
  GenerationJobManager,
  QUERY_DEVTOOLS_HEADER,
  createStreamServices,
  initializeFileStorage,
  initializeDeploymentSkills,
  maybeInjectQueryDevtoolsBootstrap,
  preAuthTenantMiddleware,
  setupGracefulShutdown,
  registerDrainTask,
  configureBookUploadTimeouts,
  updateInterfacePermissions,
} = require('@librechat/api');
const { connectDb, indexSync } = require('~/db');
const {
  updateAccessPermissions,
  sweepOrphanedPreviews,
  getRoleByName,
  seedDatabase,
} = require('~/models');
const initializeOAuthReconnectManager = require('./services/initializeOAuthReconnectManager');
const { capabilityContextMiddleware } = require('./middleware/roles/capabilities');
const createValidateImageRequest = require('./middleware/validateImageRequest');
const { startExpiredFileSweep } = require('./services/Files/process');
const { startMemoryConsolidationSweep } = require('./services/Memory/consolidationSweep');
const { startKadeNightlyRestart } = require('./services/kadeNightlyRestart');
const { startNudgeSweep, startDueTimeReporter } = require('./services/kadeNudges');
const { startMemorySummarySweep } = require('./services/kadeMemorySummarySweep');
const { initializeGitHubSkillSync } = require('./services/Skills/sync');
const { jwtLogin, ldapLogin, passportLogin } = require('~/strategies');
const { checkMigrations } = require('./services/start/migration');
const optionalJwtAuth = require('./middleware/optionalJwtAuth');
const initializeMCPs = require('./services/initializeMCPs');
const configureSocialLogins = require('./socialLogins');
const createSpaFallback = require('./utils/fallback');
const { getAppConfig } = require('./services/Config');
const staticCache = require('./utils/staticCache');
const noIndex = require('./middleware/noIndex');
const routes = require('./routes');

const { PORT, HOST, ALLOW_SOCIAL_LOGIN, DISABLE_COMPRESSION, TRUST_PROXY } = process.env ?? {};

// Allow PORT=0 to be used for automatic free port assignment
const port = isNaN(Number(PORT)) ? 3080 : Number(PORT);
const host = HOST || 'localhost';
const trusted_proxy = Number(TRUST_PROXY) || 1; /* trust first proxy by default */

const app = express();
let serverReady = false;

const SERVER_NOT_READY_CODE = 'SERVER_NOT_READY';
const CHAT_START_RETRY_AFTER_SECONDS = '1';

const rejectChatStartsUntilReady = (req, res, next) => {
  if (serverReady || req.method !== 'POST' || req.path === '/abort') {
    return next();
  }

  res.set('Retry-After', CHAT_START_RETRY_AFTER_SECONDS);
  return res.status(503).json({
    code: SERVER_NOT_READY_CODE,
    error: 'Server is still starting. Please retry shortly.',
  });
};

const configureGenerationStreams = () => {
  const streamServices = createStreamServices();
  GenerationJobManager.configure({
    ...streamServices,
    cleanupOnComplete: !isEnabled(process.env.STREAM_KEEP_COMPLETED_JOBS),
  });
  GenerationJobManager.initialize();
};

const startServer = async () => {
  const { metricsMiddleware, metricsRouter } = createMetrics();
  if (!process.env.METRICS_SECRET) {
    logger.warn('[metrics] METRICS_SECRET is not set - /metrics will return 401 for all requests');
  }

  if (typeof Bun !== 'undefined') {
    axios.defaults.headers.common['Accept-Encoding'] = 'gzip';
  }
  await connectDb();

  logger.info('Connected to MongoDB');
  indexSync().catch((err) => {
    logger.error('[indexSync] Background sync failed:', err);
  });

  app.disable('x-powered-by');
  app.set('trust proxy', trusted_proxy);

  if (isEnabled(process.env.TRUST_TENANT_HEADER)) {
    logger.warn(
      '[Security] TRUST_TENANT_HEADER is active. Ensure your reverse proxy strips and sets ' +
        'X-Tenant-Id — untrusted clients must not be able to supply it directly.',
    );
  } else if (isEnabled(process.env.TENANT_ISOLATION_STRICT)) {
    logger.warn(
      '[Security] TENANT_ISOLATION_STRICT is active while TRUST_TENANT_HEADER is disabled. ' +
        'Pre-authentication tenant headers will be ignored.',
    );
  }

  await runAsSystem(seedDatabase);
  /* Recover stuck `status: 'pending'` records from a crash mid-render.
   * `runAsSystem` is required — `File` is tenant-isolated and strict
   * mode rejects unscoped queries. Lazy sweep in the preview endpoint
   * covers anything younger than the boot cutoff. */
  runAsSystem(sweepOrphanedPreviews).catch((err) => {
    logger.error('[sweepOrphanedPreviews] Background sweep failed:', err);
  });
  const appConfig = await getAppConfig({ baseOnly: true });
  initializeFileStorage(appConfig);
  await initializeDeploymentSkills({ projectRoot: path.resolve(__dirname, '../..') });
  initializeGitHubSkillSync(appConfig);
  /* KADE CLOCK MIGRATION (July 18 2026): KADE_CLOCK_EXTERNAL=1 hands ALL
   * recurring timers to the bridge's clock service (which pokes the routes in
   * routes/kadeClock.js on schedule). Unset/anything else = the app schedules
   * itself exactly as before — that's the instant revert. */
  if (process.env.KADE_CLOCK_EXTERNAL === '1') {
    logger.info(
      '[kadeClock] KADE_CLOCK_EXTERNAL=1 — in-process timers OFF; the bridge clock owns the schedule.',
    );
    /* Phase 2 (App Sleeping): while awake, keep the bridge told when the next
     * reminder is due so it only wakes the app when something needs delivering. */
    startDueTimeReporter();
  } else {
    startExpiredFileSweep({ appConfig, loadAppConfig: getAppConfig });
    startMemoryConsolidationSweep({ appConfig, loadAppConfig: getAppConfig });
    startKadeNightlyRestart();
    startNudgeSweep();
    startMemorySummarySweep(); // KADE DREAMING nightly episodic-summary sweep + decay
  }
  /* KADE Oct 16 2026: background tasks a restart cut off are marked and the
   * character says so in the conversation (services/kadeTasks.js). */
  setTimeout(() => {
    require('./services/kadeTasks').sweepInterrupted().catch(() => {});
  }, 90 * 1000).unref();
  require('./services/kadeTasks').startTaskSweep();
  /* KADE Nov 10 2026: characters a person talks with may text first (services/kadeReachOut.js).
   * Its own hourly look, whoever owns the other timers; KADE_REACHOUT=0 or
   * KADE_REACHOUT_TIMER=0 keeps it from starting. */
  require('./services/kadeReachOut').startTimer();
  /* KADE Oct 17 2026: a deploy or restart waits for running background tasks (their hidden
   * turn runs over loopback, so this runs before the HTTP server closes) and refuses new ones. */
  registerDrainTask('background tasks', () => require('./services/kadeTasks').drain());
  await runAsSystem(async () => {
    await performStartupChecks(appConfig);
    await updateInterfacePermissions({ appConfig, getRoleByName, updateAccessPermissions });
  });

  const indexPath = path.join(appConfig.paths.dist, 'index.html');
  let indexHTML = fs.readFileSync(indexPath, 'utf8');

  // In order to provide support to serving the application in a sub-directory
  // We need to update the base href if the DOMAIN_CLIENT is specified and not the root path
  if (process.env.DOMAIN_CLIENT) {
    const clientUrl = new URL(process.env.DOMAIN_CLIENT);
    const baseHref = clientUrl.pathname.endsWith('/')
      ? clientUrl.pathname
      : `${clientUrl.pathname}/`;
    if (baseHref !== '/') {
      logger.info(`Setting base href to ${baseHref}`);
      indexHTML = indexHTML.replace(/base href="\/"/, `base href="${baseHref}"`);
    }
  }

  const sendIndexHtml = (req, res) => {
    res.set({
      'Cache-Control': process.env.INDEX_CACHE_CONTROL || 'no-cache, no-store, must-revalidate',
      Pragma: process.env.INDEX_PRAGMA || 'no-cache',
      Expires: process.env.INDEX_EXPIRES || '0',
    });
    res.vary(QUERY_DEVTOOLS_HEADER);

    const lang = req.cookies.lang || req.headers['accept-language']?.split(',')[0] || 'en-US';
    const saneLang = lang.replace(/"/g, '&quot;');
    let updatedIndexHtml = indexHTML.replace(/lang="en-US"/g, `lang="${saneLang}"`);
    updatedIndexHtml = maybeInjectQueryDevtoolsBootstrap(updatedIndexHtml, req);

    res.type('html');
    res.send(updatedIndexHtml);
  };

  app.get('/health', (_req, res) => res.status(200).send('OK'));
  app.get('/livez', (_req, res) => res.status(200).send('OK'));
  app.get('/readyz', (_req, res) => {
    if (!serverReady) {
      return res.status(503).send('NOT_READY');
    }
    return res.status(200).send('OK');
  });

  /* Middleware */
  /* Nov 26 2026 (Part 461): first of all, note whether this is one of Kade's own
   * services (X-Kade-Service) and take that header off the request, so nothing
   * after this line can log it. Blocked addresses below still apply to it. */
  app.use(require('./middleware/kadeServiceSeat').kadeServiceSeat());
  app.use(require('./kadeBlockedIps').kadeBlockedIps());
  app.use(metricsMiddleware);
  app.use(noIndex);
  app.use(express.json({ limit: '3mb' }));
  app.use(express.urlencoded({ extended: true, limit: '3mb' }));
  app.use(handleJsonParseError);

  /**
   * Express 5 Compatibility: Make req.query writable for mongoSanitize
   * In Express 5, req.query is read-only by default, but express-mongo-sanitize needs to modify it
   */
  app.use((req, _res, next) => {
    Object.defineProperty(req, 'query', {
      ...Object.getOwnPropertyDescriptor(req, 'query'),
      value: req.query,
      writable: true,
    });
    next();
  });

  app.use(mongoSanitize());
  app.use(cors());
  app.use(cookieParser());

  if (!isEnabled(DISABLE_COMPRESSION)) {
    app.use(compression());
  } else {
    console.warn('Response compression has been disabled via DISABLE_COMPRESSION.');
  }

  const community = require('./routes/kadeCommunity');
  app.get('/', community);
  app.get('/index.html', sendIndexHtml);
  // Existing iPhone builds link here. Keep their policy link on the public help page.
  app.get('/privacy', (_req, res) => res.redirect(302, '/help/privacy'));
  app.use(staticCache(appConfig.paths.dist));
  app.use(staticCache(appConfig.paths.fonts));
  app.use(staticCache(appConfig.paths.assets));
  // Voice Changer engine, read-only at /vc-engine/<version>/ (kadeVoiceChanger/CONTRACT.md section 10).
  require('./kadeVoiceChanger/serve').mountEngine(app, { logger });

  if (telemetry.enabled) {
    app.use(telemetry.telemetryMiddleware);
  }

  if (!ALLOW_SOCIAL_LOGIN) {
    console.warn('Social logins are disabled. Set ALLOW_SOCIAL_LOGIN=true to enable them.');
  }

  /* OAUTH */
  app.use(passport.initialize());
  passport.use(jwtLogin());
  passport.use(passportLogin());

  /* LDAP Auth */
  if (process.env.LDAP_URL && process.env.LDAP_USER_SEARCH_BASE) {
    passport.use(ldapLogin);
  }

  if (isEnabled(ALLOW_SOCIAL_LOGIN)) {
    await configureSocialLogins(app);
  }

  /* Per-request capability cache — must be registered before any route that calls hasCapability */
  app.use(capabilityContextMiddleware);

  /* Pre-auth tenant context for unauthenticated routes that need tenant scoping.
   * The reverse proxy / auth gateway sets `X-Tenant-Id` header for multi-tenant deployments. */
  app.use('/oauth', preAuthTenantMiddleware, routes.oauth);
  /* API Endpoints */
  app.use('/api/auth', preAuthTenantMiddleware, routes.auth);
  app.use('/api/admin', routes.adminAuth);
  app.use('/api/admin/config', routes.adminConfig);
  app.use('/api/admin/grants', routes.adminGrants);
  app.use('/api/admin/groups', routes.adminGroups);
  app.use('/api/admin/roles', routes.adminRoles);
  app.use('/api/admin/skills', routes.adminSkills);
  app.use('/api/admin/users', routes.adminUsers);
  app.use('/api/admin/audit-log', routes.adminAuditLog);
  app.use('/api/admin/convos', routes.adminConvos);
  app.use('/api/admin/memories', routes.adminMemories);
  app.use('/api/admin/diary', routes.adminDiary);
  app.use('/api/admin/mining', routes.adminMining);
  app.use('/api/diary', routes.diary);
  app.use('/api/brief', routes.brief);
  app.use('/api/access-request', routes.accessRequest);
  /* Aug 14 2026 — the Create-a-Character brain + page (PART 52). One module:
   * quiz, composer, plain-language model menu, wallet-charged portrait
   * generation, and the screen-reader-first guided page. Native build 202
   * consumes the same routes. */
  app.use('/api/kade/builder', routes.kadeCreateCharacter.router);
  app.get('/create-a-character', routes.kadeCreateCharacter.createCharacterPage);
  app.use('/api/admin/access-requests', routes.adminAccessRequests);
  app.use('/api/export', routes.exportData);
  app.use('/api/world', routes.world);
  app.use('/api/actions', routes.actions);
  app.use('/api/keys', routes.keys);
  app.use('/api/api-keys', routes.apiKeys);
  app.use('/api/user', routes.user);
  app.use('/api/search', routes.search);
  app.use('/api/messages', routes.messages);
  app.use('/api/convos', routes.convos);
  app.use('/api/presets', routes.presets);
  app.use('/api/projects', routes.projects);
  app.use('/api/prompts', routes.prompts);
  app.use('/api/skills', routes.skills);
  app.use('/api/categories', routes.categories);
  app.use('/api/endpoints', routes.endpoints);
  app.use('/api/balance', routes.balance);
  app.use('/api/models', routes.models);
  app.use('/api/config', preAuthTenantMiddleware, optionalJwtAuth, routes.config);
  app.use('/api/assistants', routes.assistants);
  app.use('/api/files', await routes.files.initialize());
  app.use('/images/', createValidateImageRequest(appConfig.secureImageLinks), routes.staticRoute);
  app.use('/api/share', preAuthTenantMiddleware, routes.share);
  app.use('/api/roles', routes.roles);
  app.use('/api/agents/chat', rejectChatStartsUntilReady);
  app.use('/api/agents', routes.agents);
  app.use('/api/banner', routes.banner);
  app.use('/api/memories', routes.memories);
  app.use('/api/permissions', routes.accessPermissions);

  app.use('/api/tags', routes.tags);
  app.use('/api/mcp', routes.mcp);
  app.use('/api/rum', routes.rum);
  app.use('/api/kade/room', routes.kadeRoom);
  app.use('/api/kade/parlor', routes.kadeParlor);
  app.use('/api/kade/lounge', routes.kadeLounge);
  app.use('/api/kade/matchmaker', routes.kadeMatchmaker);
  app.use('/api/kade/calls', routes.kadeCalls);
  app.use('/api/kade/web-voice', routes.kadeWebVoice);
  app.use('/api/kade/spotter', routes.kadeSpotter);
  app.use('/api/kade/transcribe', routes.kadeTranscribe);
  app.use('/api/kade/describe', routes.kadeDescribe);
  app.use('/api/kade/described-video', require('./routes/kadeDescribedVideo'));
  app.use('/api/kade/gpt-import', routes.kadeGptImport);
  app.use('/api/kade/clock', routes.kadeClock);
  app.use('/api/kade/sound-booth', routes.kadeSoundBooth);
  // Part 181 (Sep 11 2026): the Reading Room — books read by a voice, and the family media library.
  app.use('/api/kade/reading-room', routes.kadeReadingRoom);
  app.use('/api/kade/titles', routes.kadeTitles);
  // Part 293 (Sep 25 2026): the Family feature pack map, per person.
  app.use('/api/kade/features', require('./routes/kadeFeatures'));
  // Sep 29 2026: Family history, private to matched family (docs/FAMILY_HISTORY.md).
  app.use('/api/kade/family-history', require('./routes/kadeFamilyHistory'));
  // Oct 16 2026: puppet bodies for characters (services/kadePuppet, models/kadeAgentBody).
  app.use('/api/kade/agent-body', require('./routes/kadeAgentBody'));
  // Oct 16 2026: a character's soul state for the person, and characters speaking first.
  app.use('/api/kade/soul', require('./routes/kadeSoul'));
  // Oct 29 2026: owner circles behind every character's WHO line (services/kadeCircle.js), admin only.
  app.use('/api/kade/circles', require('./routes/kadeCircles'));
  // Oct 16 2026: Kade's yes before Forge ships (services/kadeApprovals.js).
  app.use('/api/kade/approvals', require('./routes/kadeApprovals'));
  // Oct 18 2026: the Arcade: catalog, manifests and one-hour signed game packs (packages/api arcade/ARCADE.md).
  app.use('/api/kade/arcade', require('./routes/kadeArcade'));
  // Nov 18 2026: the Voice Changer and its effects rack: config, saving to My Creations, presets,
  // favourites, and the storage fetch the Sound Booth hand-off uses.
  app.use('/api/kade/voice-changer', require('./routes/kadeVoiceChanger').build());
  app.use('/api/kade', routes.kadeLiveFace); // Oct 28 2026: sight flag + live video faces
  app.use('/api/kade', routes.kade);

  app.use('/metrics', metricsRouter);

  /** Friendly URLs for the usage dashboard + Feed the Server page (HTML shells;
   * client JS self-authenticates via /api/auth/refresh then calls /api/kade APIs). */
  app.get('/usage-dashboard', routes.kade.dashboardPage);
  app.get('/logs', routes.kade.logsPage);
  app.get('/feedback-dashboard', routes.kade.feedbackPage);
  app.get('/feedback', routes.kade.feedbackFormPage); // Android's Send feedback row (Sep 23 2026)
  app.get('/notifications', routes.kade.notificationsPage);
  app.get('/describe', routes.kadeDescribe.page);
  app.get('/described-video', require('./routes/kadeDescribedVideo').page);
  app.get('/import', routes.kadeGptImport.importPage);
  app.get('/feed-the-server', routes.kade.feedPage);
  app.get('/my-creations', routes.kade.creationsPage);
  app.get('/sound-booth', routes.kade.soundBoothPage);
  app.get('/sound-booth/voices', routes.kade.voiceLabPage);
  // Nov 18 2026: the Voice Changer page, and the hidden engine page the phone apps load (no-store).
  // KADE_VOICE_CHANGER=0 switches both pages off (routes/kadeVoiceChanger.js).
  app.get('/voice-changer', require('./routes/kadeVoiceChanger').voiceChangerPage);
  app.get('/voice-changer/engine', require('./routes/kadeVoiceChanger').enginePage);
  app.get('/agent-work', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(path.join(appConfig.paths.dist, 'assets/tasks/work.html'));
  });
  app.get('/wall-of-fame', routes.kade.wallPage);
  // Part 116.4: /tools folded into Home (her word: "it all looks good"); the
  // old hub stays reachable at /tools-legacy for one release in case a
  // bookmark points at it.
  app.get('/tools', (_req, res) => res.redirect(302, '/home'));
  app.get('/tools-legacy', routes.kade.toolsPage);
  // Part 116.3 — Kade Home layer (mirrors the native home screen).
  app.get('/home', routes.kade.homePage);
  app.use(community);
  app.get('/publish', (_req, res) => res.redirect(302, '/assets/community/publish.html'));
  // Part 116.4 — real addresses for what used to be "wherever the side panel
  // happened to be": the React shell reads ?panel= / ?open= (UnifiedSidebar,
  // Root) and opens the right thing, then strips the param.
  // Part 116.6: /agent-builder, /bookmarks, /memories, /files and /settings
  // are real pages in the React app now (client/src/components/Kade), served
  // by the SPA fallback below. The 302s that lived here for one hour are gone.
  app.get('/conversations', routes.kade.conversationsPage);
  app.get('/announcements', routes.kade.announcementsPage);
  app.get('/you', routes.kade.youPage);
  app.get('/pronunciation-dictionary', routes.kade.pronunciationDictionaryPage);
  app.get('/logbook', routes.kade.diaryPage);
  app.get('/brief', routes.kade.briefPage);
  app.get('/request-access', routes.kade.requestAccessPage);
  app.get('/reset-by-phone', routes.kade.phoneResetPage);
  /* Dec 5 2026: change your password on the website while signed in. */
  app.get('/change-password', routes.kade.changePasswordPage);
  /* Phones' and browsers' password checkers open this address to change a password. */
  app.get('/.well-known/change-password', (_req, res) => res.redirect(302, '/change-password'));
  app.get('/access-requests', routes.kade.accessRequestsPage);
  app.get('/world', routes.kade.worldPage);
  app.get('/diary', (_req, res) => res.redirect(302, '/logbook'));
  app.get('/kade-tabbar.js', routes.kade.tabBarAssetPage);
  app.get('/parlor', routes.kadeParlor.page);
  app.get('/library', routes.kadeReadingRoom.page);
  app.get('/library/:view', routes.kadeReadingRoom.page); // Nov 10 2026: the front desk's small pages (search, folders, ...)
  app.get('/reading-room', routes.kadeReadingRoom.page); // the room's first name still works
  app.get('/family-history', require('./routes/kadeFamilyHistoryPage').page); // Sep 29 2026, docs/FAMILY_HISTORY.md
  app.get('/lounge', routes.kadeLounge.page);
  // July 24 2026: the Lounge grew up into KADE'S CLUBHOUSE — /clubhouse is
  // the pretty front door; /lounge stays alive forever (native build 154's
  // in-app doorway points at it).
  app.get('/clubhouse', routes.kadeLounge.page);
  app.get('/clubhouse-engine', routes.kadeLounge.enginePage); // headless publisher for the native app
  app.get('/live-face', routes.kadeLiveFace.page); // Oct 28 2026: the live video face the phone loads
  app.get('/debate-room', routes.kadeRoom.page);
  app.get('/conversation-hall', routes.kadeRoom.hallPage);
  app.get('/game-room', routes.kade.gameRoomPage);
  app.get('/matchmaker', routes.kadeMatchmaker.page);
  app.get('/spotter', routes.kadeSpotter.page);
  app.get('/transcribe', routes.kadeTranscribe.page);
  app.get('/calls', routes.kadeCalls.page);
  app.get(['/help', '/help/*path'], publicHelp);

  /** 404 for unmatched API routes */
  app.use('/api', apiNotFound);

  /** SPA fallback - serve index.html for all unmatched routes */
  app.use(createSpaFallback(sendIndexHtml));

  /** Record trace errors before the final error controller. */
  if (telemetry.enabled) {
    app.use(telemetry.telemetryErrorMiddleware);
  }
  /** Error handler (must be last - Express identifies error middleware by its 4-arg signature) */
  app.use(ErrorController);

  configureGenerationStreams();

  const server = app.listen(port, host, async (err) => {
    if (err) {
      logger.error('Failed to start server:', err);
      process.exit(1);
    }

    if (host === '0.0.0.0') {
      logger.info(
        `Server listening on all interfaces at port ${port}. Use http://localhost:${port} to access it`,
      );
    } else {
      logger.info(`Server listening at http://${host == '0.0.0.0' ? 'localhost' : host}:${port}`);
    }

    /**
     * The listen callback is async, so any rejection from these awaits would
     * otherwise be detached from `startServer().catch(...)` (which only
     * catches errors that happen before `app.listen`). Without explicit
     * handling, the global `unhandledRejection` handler would swallow init
     * failures and leave the server listening but only partially
     * initialized — passing liveness checks while serving broken requests.
     */
    try {
      await runAsSystem(async () => {
        await initializeMCPs();
        await initializeOAuthReconnectManager();
      });
      await checkMigrations();

      const inspectFlags = process.execArgv.some((arg) => arg.startsWith('--inspect'));
      if (inspectFlags || isEnabled(process.env.MEM_DIAG)) {
        memoryDiagnostics.start();
      }
      serverReady = true;
      logger.info('Server readiness checks passing.');
    } catch (initErr) {
      serverReady = false;
      logger.error('Post-listen initialization failed:', initErr);
      process.exit(1);
    }
  });

  configureBookUploadTimeouts(server);
  setupGracefulShutdown(server);
};

/**
 * Boot rejections (e.g. `connectDb`, `getAppConfig`, `performStartupChecks`)
 * must remain fail-fast: a half-initialized process with no listening HTTP
 * server should die immediately so the orchestrator restarts it, instead of
 * being kept alive by the `unhandledRejection` handler below until the
 * liveness probe eventually times out. Mirrors the pattern in
 * `experimental.js`.
 */
startServer().catch((err) => {
  logger.error('Failed to start server:', err);
  process.exit(1);
});

let messageCount = 0;
process.on('uncaughtException', (err) => {
  if (!err.message.includes('fetch failed')) {
    logger.error('There was an uncaught error:', err);
  }

  if (err.message && err.message?.toLowerCase()?.includes('abort')) {
    logger.warn('There was an uncatchable abort error.');
    return;
  }

  if (err.message.includes('GoogleGenerativeAI')) {
    logger.warn(
      '\n\n`GoogleGenerativeAI` errors cannot be caught due to an upstream issue, see: https://github.com/google-gemini/generative-ai-js/issues/303',
    );
    return;
  }

  if (err.message.includes('fetch failed')) {
    if (messageCount === 0) {
      logger.warn('Meilisearch error, search will be disabled');
      messageCount++;
    }

    return;
  }

  if (err.message.includes('OpenAIError') || err.message.includes('ChatCompletionMessage')) {
    logger.error(
      '\n\nAn Uncaught `OpenAIError` error may be due to your reverse-proxy setup or stream configuration, or a bug in the `openai` node package.',
    );
    return;
  }

  if (err.stack && err.stack.includes('@librechat/agents')) {
    logger.error(
      '\n\nAn error occurred in the agents system. The error has been logged and the app will continue running.',
      {
        message: err.message,
        stack: err.stack,
      },
    );
    return;
  }

  if (isEnabled(process.env.CONTINUE_ON_UNCAUGHT_EXCEPTION)) {
    logger.error('Unhandled error encountered. The app will continue running.', {
      name: err?.name,
      message: err?.message,
      stack: err?.stack,
    });
    return;
  }

  process.exit(1);
});

/**
 * Unhandled promise rejection handler.
 *
 * Node 15+ terminates the process by default when a promise rejection is
 * unhandled. MCP OAuth reconnect storms and streamable-HTTP transport resets
 * can produce transient fire-and-forget rejections (ECONNRESET, token refresh
 * races) that are recoverable — the server should log and keep serving other
 * requests rather than silently crash under load.
 *
 * Non-Error reasons are forwarded as-is so structured payloads (e.g.
 * `{ code: "ECONNRESET", errno: -104 }`) survive instead of being collapsed to
 * "[object Object]" by `String()`.
 */
process.on('unhandledRejection', (reason) => {
  if (reason instanceof Error) {
    logger.error('Unhandled promise rejection. The app will continue running.', {
      name: reason.name,
      message: reason.message,
      stack: reason.stack,
      cause: reason.cause,
    });
    return;
  }
  logger.error('Unhandled promise rejection. The app will continue running.', { reason });
});

/** Export app for easier testing purposes */
module.exports = app;
