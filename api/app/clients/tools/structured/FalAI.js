const axios = require('axios');
const mongoose = require('mongoose');
const { falStudioSchema, falNarrationInstructions } = require('@librechat/api');
const { Tool } = require('@librechat/agents/langchain/tools');
const { logger } = require('@librechat/data-schemas');
const { logKadeUsage, KadeUsage, priceFactorForUser, refundUsageOnce } = require('~/models/kadeUsage');
const { logKadeAsset, KadeAsset } = require('~/models/kadeAsset');
const { userPriceFactor, payerFromReq } = require('~/server/services/kadeRealCost');
const { SEED_MODELS, seedDefault, seedPlan, seedUrl, seedCost, seedBody, seedGateUSD } = require('~/server/services/kadeSeedAudio');

/**
 * FalAI ("fal_studio") — video + design-image generation via fal.ai.
 *
 * Models (verified July 2026):
 *  - Video standard: fal-ai/kling-video/v3/standard/text-to-video ($0.084/s, +audio $0.126/s)
 *  - Video premium:  fal-ai/veo3.1/fast ($0.10/s, +audio $0.15/s @1080p)
 *  - Image→video:    fal-ai/kling-video/v3/standard/image-to-video (param start_image_url; $0.084/s)
 *  - Image:          fal-ai/bytedance/seedream/v4.5/text-to-image ($0.04/image, 4K, best text-in-image)
 *
 * Auth: FAL_KEY env var (or per-user key via the tool auth dialog).
 * Usage is logged to kadeusage (services fal_video / fal_image) at submit
 * time with the deterministic per-second price so it lands on the user's tab.
 *
 * SPEND GUARDRAIL: video generation is capped per user per calendar month
 * (KADE_FAL_MONTHLY_CAP_USD, default $5; 0 disables; admins exempt). The cap
 * counts all fal spend (video + Seedream images) already logged this month.
 */
const FAL_MODELS = {
  image: 'fal-ai/bytedance/seedream/v4.5/text-to-image',
  video_standard: 'fal-ai/kling-video/v3/standard/text-to-video',
  video_premium: 'fal-ai/veo3.1/fast',
  video_animate: 'fal-ai/kling-video/v3/standard/image-to-video',
  /* Dec 9 2026: Seed Audio moved to 1.5. The address, price and limits of each take now come
   * from services/kadeSeedAudio.js (KADE_SEED_AUDIO_MODEL=1.0 goes back), so this line is only
   * the name of the model the server is set to. */
  audio: seedDefault().endpoint,
  song_lyria: 'fal-ai/lyria3/pro',
  song_minimax: 'fal-ai/minimax-music/v2.6',
};
const QUEUE_ALIAS = {
  video_standard: 'fal-ai/kling-video',
  video_premium: 'fal-ai/veo3.1',
  video_animate: 'fal-ai/kling-video',
};

// Seed Audio 1.0 preset voices (English/Chinese leaning). A reference clip in
// audio_urls overrides any preset. Dec 9 2026: Seed Audio 1.5 has no preset voices, so a
// take that picks one of these is still made by 1.0, at 1.0's price (kadeSeedAudio.js).
const AUDIO_VOICES = [
  'vivi_mixed_en_zh_ja_es_id', 'mindy_en_es_id_pt_zh', 'kian_en_zh', 'cedric_en_zh',
  'sophie_en_zh', 'jean_en_zh', 'magnus_en_zh', 'mabel_en_zh', 'nadia_en_zh',
  'opal_en_zh', 'pearl_en_zh', 'quentin_en_zh', 'corinne_mixed_en_zh',
  'esther_mixed_en_zh', 'lyla_mixed_en_zh', 'tracy_es_zh', 'sandy_es_mixed_en_zh',
  'felix_zh', 'celeste_zh', 'monkey_king_zh',
];

const MONTHLY_CAP_USD = (() => {
  const v = parseFloat(process.env.KADE_FAL_MONTHLY_CAP_USD ?? '5');
  return Number.isFinite(v) ? v : 5;
})();

const falJsonSchema = falStudioSchema;

class FalAI extends Tool {
  constructor(fields = {}) {
    super();
    this.override = fields.override ?? false;
    this.userId = fields.userId;
    this.req = fields.req;
    /* The character's own name: "yes, <name>, go ahead" is a yes to a song price. */
    this.agentName = typeof fields.agentName === 'string' ? fields.agentName : undefined;
    this.name = 'fal_studio';
    /* Part 295 ("Yes, double everything"): every price the model is told is what THIS person pays,
     * the platform factor x fal's price, and the real price for Kade. */
    /* Oct 20 2026: priced for the account (factor 1 for a Family pack member); a tool built for
     * someone the request does not hold keeps the signed-in person's role price, as before. */
    const f = userPriceFactor(payerFromReq(fields.req, fields.userId) || fields.req?.user?.role);
    const p = (usd) => (usd * f).toFixed(2);
    /* Dec 9 2026: the audio lines below follow the Seed Audio model the server is set to
     * (1.5 by default, $0.15 a minute; KADE_SEED_AUDIO_MODEL=1.0 goes back to $0.1875), so a
     * character is never told a price or a skill the model in use does not have. */
    const seed = seedDefault();
    const seedOld = SEED_MODELS['1.0'];
    const seedCents = Math.round(seed.usdPerMin * 100 * f);
    const seedTwoMin = Math.round(seed.usdPerMin * 200 * f);
    this.description =
      `Generate short AI VIDEOS (Kling 3.0 standard / Veo 3.1 Fast premium), ANIMATE still images into video (image-to-video), make best-in-class design IMAGES with legible text (Seedream 4.5), and generate CINEMATIC AUDIO — dialogue, sound effects, music and voice cloning (${seed.name}) — via fal.ai. ` +
      `Video costs real money per second (~$${p(0.42)}-${p(1.3)} per clip) and takes 1-4 minutes to render; images cost ~$${p(0.04)} and audio ~$${p(seed.usdPerMin)}/minute, both fast. ` +
      `Each user has a ~$${+(MONTHLY_CAP_USD * f).toFixed(2)}/month fal budget; the tool enforces it and says so politely if they've hit it.`;
    this.description_for_model =
      this.description +
      " For video: tell the user the clip is rendering and the rough cost BEFORE generating. If generate_video or animate_image returns a request_id instead of a URL: you CANNOT send messages on your own later, so NEVER say 'I'll ping you' or 'I'll check back' — instead END your reply by asking the user to send any message in ~2 minutes ('just say ready'), and on their NEXT message call check_video FIRST and deliver the result before anything else. " +
      "animate_image with no image_url automatically animates the photo the user uploaded (last 24 hours), or else their most recent generated image — perfect for 'here's my dog, make him wag' or 'now make it move'. Its reply names WHICH image it used: repeat that to the user so nothing gets animated by surprise. animate_image always renders on Kling standard — never promise premium/Veo for an animation. " +
      `Before any video, if the user hasn't specified, ask ONCE whether they want sound (recommended here — blind users experience video through audio; standard 5s: ~$${p(0.63)} with sound vs ~$${p(0.42)} silent) and only use premium quality when the user picks it. ` +
      'Always show returned media as markdown: images as ![desc](url), videos as [Watch the video](url), audio as [Play the audio](url). Enhance thin prompts into rich visual descriptions first. ' +
      falNarrationInstructions +
      (seed.version === '1.0'
        ? "AUDIO (generate_audio, Seed Audio 1.0): cinematic scenes with dialogue + sound effects + music + ambience in one ~2-min pass, plus TTS, voice cloning, and editing existing clips (extend / inpaint / stitch / swap a line). It returns FAST and synchronously with a real audio URL — there is NO request_id and NO check step, so never promise to follow up. Return it as [Play the audio](url) so it plays inline; it is auto-saved to the gallery with a blind-friendly description of what the listener will hear. It costs ~$" + p(seed.usdPerMin) + "/min (about " + seedCents + " cents a minute, " + seedTwoMin + " cents for a full 2 minutes) and rides the same monthly fal budget — mention the cost but there is no need to pre-ask for a normal clip. For voice cloning or editing, pass reference clips in audio_urls (or set use_recent_audio:true for 'my last clip'). English and Chinese only; keep prompts under 2,048 characters. "
        : "AUDIO (generate_audio, Seed Audio 1.5): cinematic scenes with dialogue + sound effects + music + ambience in one pass, plus TTS and voice cloning from reference clips. Seed Audio 1.5 PERFORMS LINES: put every spoken or sung line in double quotes after its speaker, and write each line in the language it should be heard in. It returns FAST and synchronously with a real audio URL — there is NO request_id and NO check step, so never promise to follow up. Return it as [Play the audio](url) so it plays inline; it is auto-saved to the gallery with a blind-friendly description of what the listener will hear. It costs ~$" + p(seed.usdPerMin) + "/min (about " + seedCents + " cents a minute, " + seedTwoMin + " cents for 2 minutes) and rides the same monthly fal budget — mention the cost but there is no need to pre-ask for a normal clip. To clone a voice, pass reference clips in audio_urls and name them @Audio1 to @Audio3 in the prompt; 1.5 uses a clip for the voice and the performance, it does not edit the clip. THREE KINDS OF CLIP ARE STILL MADE BY THE OLDER SEED AUDIO 1.0, at ~$" + p(seedOld.usdPerMin) + "/min and about 2 minutes at most, because 1.5 cannot make them: a prompt with NO quoted line (a pure sound effect or an ambience bed, so every effect made with the rules below), a clip with a preset voice, and extending or editing the person's last clip (use_recent_audio:true). The reply says which model made the clip and what it cost; relay that. One clip takes a prompt of up to 2,048 characters. ") +
      /* ── KADE 2026-08-11: WHAT WE LEARNED MAKING ~90 REAL SOUNDS ──────────
       * Her ask was "agents that use seedaudio and informing them," rolled
       * fleet-wide. This lives in the TOOL description rather than in 223
       * agent instructions on purpose: every sound-capable agent inherits it
       * here, current and future, in one commit -- the same reasoning as the
       * autoTools fleet-roll. Every line below was paid for in failed takes
       * and graded by a blind listener, so none of it is theory.
       * Full receipts: PROJECT_STATUS PART 45.1. */
      "MAKING SOUND EFFECTS THAT ACTUALLY WORK (learned the hard way on this platform, ~90 files, every line measured not guessed): " +
      "(1) DESCRIBE THE SCENE, NOT THE WAVEFORM. A person, doing a thing, in a place. Prompts stuffed with texture verbs (RINGING, SNAPPED, zipping, crackling) produce texture soup that listeners identify as plastic bags and velcro. Seed Audio follows instructions faithfully, which means it follows BAD instructions faithfully too. " +
      "(2) ASK FOR A CROWD, NOT ONE OF THE THING. Want a footstep? Ask for someone walking a long way across that surface, then take one step out of the take. A single isolated instance comes out thin; a dense take gives many usable variants from one generation. " +
      "(3) INTERIORS NEED LAYERS. A one-shot 'busy diner' reads as a street or a train station every time. Generate the layers separately (room murmur alone, the grill alone), then mix them, quieter underneath. " +
      "(4) IT CANNOT DO INTIMATE HAND-FOLEY, and this is measured, not a hunch: coins in a palm and paper money handling failed every attempt, landing at 9-12kHz (thin, no body) where real coin sounds carry 1.5-3.4kHz. For anything small and close in the hands, a two-minute phone recording of the real thing beats anything generated. Say so plainly instead of burning attempts. " +
      "(5) A LOOP CONTAINS NOTHING THAT HAPPENS ONCE. Any background bed meant to repeat must have no single event in it -- one poured coffee becomes a poured coffee every eight seconds, forever. " +
      "(6) SEED AUDIO IS FOLEY AND SCENES, NOT MUSIC. A music request comes back as an object being dropped on a table. Real music is generate_song (Lyria 3 Pro or Minimax), a different action on this same tool. " +
      "(7) KEEP A MASTER LOSSLESS. If the clip is worth keeping or will be cut up later, set audio_quality:'high' -- same price, Seed bills by length not quality. Compress once, at the end, never twice.";
    this.schema = falJsonSchema;
    this.apiKey = fields.FAL_KEY || process.env.FAL_KEY || '';
    if (!this.apiKey && !this.override) {
      throw new Error('Missing FAL_KEY — add a fal.ai API key to enable video/design generation.');
    }
  }

  headers() {
    return { Authorization: `Key ${this.apiKey}`, 'Content-Type': 'application/json' };
  }

  logUsage(service, quantity, unit, costUSD, metadata) {
    logKadeUsage({ userId: this.userId, service, quantity, unit, costUSD, metadata }).catch(() => {});
  }

  /** Part 295: what the billed person pays for a real fal price (the real price for Kade). */
  async userPrice(usd) {
    if (this._priceFactor == null) this._priceFactor = await priceFactorForUser(this.userId);
    return (Number(usd) || 0) * this._priceFactor;
  }

  /**
   * Monthly fal spend guardrail (videos only — images are pennies).
   * Returns null when the job may proceed, or a polite refusal string.
   * Fails OPEN on internal errors: a DB hiccup should not break video, and
   * every generation still logs spend regardless.
   */
  async checkBudget(estUSD) {
    try {
      if (!MONTHLY_CAP_USD || MONTHLY_CAP_USD <= 0 || !this.userId) {
        return null;
      }
      const oid = new mongoose.Types.ObjectId(String(this.userId));
      const User = mongoose.models.User;
      if (User) {
        const u = await User.findById(oid).select('role').lean();
        if (u && String(u.role).toUpperCase() === 'ADMIN') {
          return null;
        }
      }
      // KADE prepaid Stage A: fal draws from the shared wallet ($1 = 1,000,000 credits).
      // Admin already returned null above. Block at $0. Fail open on any error.
      // Part 295: the wallet pays the platform factor x fal's price, so that is what must fit.
      const f = await this.userPrice(1);
      try {
        const Balance = mongoose.models.Balance;
        if (Balance) {
          const bal = await Balance.findOne({ user: oid }).select('tokenCredits').lean();
          if (bal && typeof bal.tokenCredits === 'number') {
            const dollars = bal.tokenCredits / 1e6;
            const need = estUSD * f;
            if (dollars - need < 0) {
              logger.info(`[FalAI] wallet block: user ${this.userId} has $${dollars.toFixed(2)}, needs $${need.toFixed(2)}`);
              return (
                `OUT OF CREDITS — do not retry. This user has about $${dollars.toFixed(2)} of prepaid credits left, ` +
                `and this (~$${need.toFixed(2)}) would go over. Tell them warmly they've used up their credits for now ` +
                `and can ask Kade to add more; a picture is nearly free if they want something small.`
              );
            }
          }
        }
      } catch (e) { /* fail open — never block on a balance-check error */ }
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const agg = await KadeUsage.aggregate([
        {
          $match: {
            user: oid,
            service: { $in: ['fal_video', 'fal_image', 'fal_audio', 'fal_song'] },
            createdAt: { $gte: monthStart },
          },
        },
        { $group: { _id: null, total: { $sum: '$costUSD' } } },
      ]);
      const spent = agg?.[0]?.total || 0;
      if (spent + estUSD > MONTHLY_CAP_USD) {
        const resetDate = new Date(now.getFullYear(), now.getMonth() + 1, 1).toLocaleDateString(
          'en-US',
          { month: 'long', day: 'numeric' },
        );
        logger.info(`[FalAI] budget block: user ${this.userId} spent $${spent.toFixed(2)} of $${MONTHLY_CAP_USD}`);
        /* The cap is kept in real dollars; the person hears it at their own prices (Part 295). */
        return (
          `BUDGET REACHED — do not retry. This user has used $${(spent * f).toFixed(2)} of their ` +
          `$${(MONTHLY_CAP_USD * f).toFixed(2)} monthly video budget, and this clip (~$${(estUSD * f).toFixed(2)}) would go over. ` +
          `Tell them warmly that they've hit their video budget for this month, it resets on ${resetDate}, ` +
          'and offer a picture instead (images are outside the cap and nearly free).'
        );
      }
      return null;
    } catch (err) {
      logger.warn('[FalAI] budget check failed open:', err.message);
      return null;
    }
  }

  async _call(data) {
    const { action } = data || {};
    try {
      if (action === 'generate_image') return await this.generateImage(data);
      if (action === 'generate_video') return await this.generateVideo(data);
      if (action === 'animate_image') return await this.animateImage(data);
      if (action === 'check_video') return await this.checkVideo(data);
      if (action === 'generate_audio') return await this.generateAudio(data);
      if (action === 'generate_song') return await this.generateSong(data);
      if (action === 'generate_narration') return await this.generateNarration(data);
      if (action === 'check_narration') return await this.checkNarration(data);
      return "Unknown action. Use 'generate_image', 'generate_video', 'animate_image', 'check_video', 'generate_audio', 'generate_song', 'generate_narration', or 'check_narration'.";
    } catch (err) {
      const msg = err?.response?.data ? JSON.stringify(err.response.data).slice(0, 300) : err.message;
      logger.error('[FalAI] error:', msg);
      return `fal.ai request failed: ${msg}`;
    }
  }

  async generateImage(data) {
    if (!data.prompt) return 'prompt is required for generate_image.';
    const body = {
      prompt: data.prompt,
      image_size: data.image_size || 'landscape_4_3',
      num_images: 1,
      enable_safety_checker: true,
    };
    const r = await axios.post(`https://fal.run/${FAL_MODELS.image}`, body, {
      headers: this.headers(),
      timeout: 120000,
    });
    const img = r.data?.images?.[0];
    if (!img?.url) return 'Seedream returned no image. Try rewording the prompt.';
    this.logUsage('fal_image', 1, 'images', 0.04, { model: 'seedream-4.5' });
    logKadeAsset({
      userId: this.userId,
      kind: 'image',
      service: 'fal_image',
      url: img.url,
      prompt: data.prompt,
      model: 'seedream-4.5',
      costUSD: 0.04,
    }).catch(() => {});
    return `![${(data.prompt || 'generated image').slice(0, 80).replace(/[[\]]/g, '')}](${img.url})\n\nImage generated with Seedream 4.5 (~$${(await this.userPrice(0.04)).toFixed(2)}). Saved to your gallery at /my-creations.`;
  }

  audioCost(seconds, model = seedDefault()) {
    // fal's listed price per minute of generated audio, kept to 3 decimals. Dec 9 2026:
    // Seed Audio 1.5 is $0.15 and 1.0 is still $0.1875 (it was $0.075 when this shipped in
    // July; Part 119.2 found every fal_audio row under-counting 2.5x). The price is the one
    // for the model that made THIS clip, so a take kept on 1.0 is not logged at 1.5's price.
    return seedCost(seconds, model);
  }

  /** Absolutize a site-relative URL and re-sign it if it is a stale S3 link. */
  async absoluteResign(u) {
    let src = String(u || '').trim();
    if (src && !/^https?:\/\//i.test(src)) {
      const base = (process.env.DOMAIN_SERVER || 'https://kademurdock.com').replace(/\/$/, '');
      src = base + (src.startsWith('/') ? src : '/' + src);
    }
    try {
      const { needsRefresh, getNewS3URL } = require('@librechat/api');
      if (
        typeof needsRefresh === 'function' &&
        typeof getNewS3URL === 'function' &&
        /[?&]X-Amz-/.test(src) &&
        needsRefresh(src, 300)
      ) {
        src = await getNewS3URL(src);
      }
    } catch (e) {
      logger.warn('[FalAI] audio ref re-sign skipped:', e.message);
    }
    return src;
  }

  /**
   * Resolve up to 3 reference clips for Seed Audio. Explicit audio_urls win.
   * With none given, use_recent_audio pulls the user's most recent uploaded
   * (last 24h) or generated audio as @Audio1 — the "extend/edit my last clip"
   * flow. Brand-new scenes pass nothing and stay reference-free.
   */
  async resolveAudioRefs(data, { wavOrMp3 = false } = {}) {
    let raw = [];
    if (Array.isArray(data.audio_urls)) {
      raw = data.audio_urls.filter(Boolean).map(String);
    } else if (typeof data.audio_urls === 'string' && data.audio_urls.trim()) {
      raw = [data.audio_urls.trim()];
    }
    let note = '';
    /* Dec 9 2026: true when the clip is "my last clip" (use_recent_audio), the extend-or-edit
     * flow. Seed Audio 1.5 only uses a clip as a voice reference, so that flow stays on 1.0. */
    let recent = false;
    if (raw.length === 0 && this.userId) {
      const oid = new mongoose.Types.ObjectId(String(this.userId));
      const File = mongoose.models.File;
      // 1) Audio files attached to THIS message win — freshly uploaded, in the
      //    order attached, and scoped to this turn (no bleed from an earlier
      //    conversation's uploads).
      try {
        const ids = this._currentMessageAudioFileIds();
        if (File && ids.length) {
          const docs = await File.find({
            user: oid,
            file_id: { $in: ids },
            type: /^audio\//,
          }).lean();
          const byId = new Map(docs.map((d) => [String(d.file_id), d]));
          const ordered = ids
            .map((id) => byId.get(String(id)))
            .filter(Boolean)
            .slice(0, 3);
          if (ordered.length) {
            raw = ordered.map((d) => String(d.filepath)).filter(Boolean);
            const names = ordered
              .map((d, i) => `@Audio${i + 1} = ${d.filename ? '"' + String(d.filename).slice(0, 40) + '"' : 'clip'}`)
              .join(', ');
            note = `Using the ${raw.length} clip${raw.length > 1 ? 's' : ''} you attached here (${names}).`;
          }
        }
      } catch (e) {
        logger.warn('[FalAI] current-message audio lookup failed:', e.message);
      }
      // 2) "extend/edit my last clip" with nothing attached to this message:
      //    the single most-recent uploaded clip, else the last generated clip.
      if (raw.length === 0 && data.use_recent_audio) {
        try {
          if (File) {
            const up = await File.findOne({
              user: oid,
              type: /^audio\//,
              createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
            })
              .sort({ createdAt: -1 })
              .lean();
            if (up?.filepath) {
              raw = [String(up.filepath)];
              recent = true;
              note = up.filename
                ? `Reference @Audio1 = the clip you uploaded ("${String(up.filename).slice(0, 60)}").`
                : 'Reference @Audio1 = the clip you uploaded.';
            }
          }
        } catch (e) {
          logger.warn('[FalAI] recent audio lookup failed:', e.message);
        }
        if (raw.length === 0) {
          const latest = await KadeAsset.findOne({ user: oid, kind: 'audio' })
            .sort({ createdAt: -1 })
            .lean();
          if (latest?.url) {
            raw = [String(latest.url)];
            recent = true;
            note = 'Reference @Audio1 = your most recent generated clip.';
          }
        }
      }
    }
    const urls = [];
    for (const u of raw.slice(0, 3)) {
      const abs = await this.absoluteResign(u);
      urls.push(await this.trimAudioRefIfLong(abs, { wavOrMp3 }));
    }
    return { urls, note, recent: recent && urls.length > 0 };
  }

  /** file_ids of audio files attached to the CURRENT message (req.body.files). */
  _currentMessageAudioFileIds() {
    try {
      const files = this.req && this.req.body && this.req.body.files;
      if (!Array.isArray(files)) {
        return [];
      }
      return files
        .filter((f) => f && (!f.type || /^audio\//.test(String(f.type))))
        .map((f) => f && (f.file_id || f.fileId))
        .filter(Boolean)
        .map(String);
    } catch (e) {
      void e;
      return [];
    }
  }

  /**
   * Seed Audio caps voice-clone reference clips at 30 seconds. If a resolved
   * reference is longer, download it, trim to 29s (mono 24kHz WAV via ffmpeg),
   * re-host on S3, and return the trimmed URL. Fails OPEN (returns the original
   * URL) if ffprobe/ffmpeg or the S3 upload isn't available.
   */
  async trimAudioRefIfLong(url, { wavOrMp3 = false } = {}) {
    const fs = require('fs');
    const os = require('os');
    const path = require('path');
    const { spawnSync } = require('child_process');
    let tmpIn = null;
    let tmpOut = null;
    try {
      if (!url || !/^https?:\/\//i.test(url) || !this.userId) {
        return url;
      }
      const resp = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 30000,
        maxContentLength: 15 * 1024 * 1024,
      });
      tmpIn = path.join(os.tmpdir(), `kade-ref-${Date.now()}-${Math.random().toString(36).slice(2)}`);
      fs.writeFileSync(tmpIn, Buffer.from(resp.data));
      const probe = spawnSync(
        'ffprobe',
        ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', tmpIn],
        { encoding: 'utf8', timeout: 15000 },
      );
      const dur = parseFloat(String(probe.stdout || '').trim());
      /* Dec 9 2026: Seed Audio 1.5 reads reference clips as WAV or MP3 only (1.0 also took
       * Ogg Opus). For a Seed take (wavOrMp3), a short clip that is plainly something else
       * (Ogg, FLAC, M4A) now gets the same WAV copy a long clip gets. A file whose kind cannot
       * be told is left as it is, and a narration reference is never converted here. */
      let otherFormat = false;
      if (wavOrMp3) {
        try {
          const kind = require('~/server/routes/kadeSoundBoothSeedClips').sniffFormat(Buffer.from(resp.data));
          otherFormat = !!kind && kind !== 'wav' && kind !== 'mp3';
        } catch (e) {
          void e;
        }
      }
      /* Oct 2 2026: fal refuses anything over 30.0 s ("Maximum is 30.0 seconds"), so a
       * 30.1 s clip used to pass this check and fail the render. Same margin as the booth. */
      if (!Number.isFinite(dur) || (dur <= 29.5 && !otherFormat)) {
        return url;
      }
      tmpOut = `${tmpIn}.wav`;
      const cut = spawnSync(
        'ffmpeg',
        ['-y', '-i', tmpIn, '-t', '29', '-ac', '1', '-ar', '24000', tmpOut],
        { timeout: 30000 },
      );
      if (cut.status !== 0 || !fs.existsSync(tmpOut)) {
        logger.warn('[FalAI] reference trim: ffmpeg failed, using original clip');
        return url;
      }
      const buffer = fs.readFileSync(tmpOut);
      const { saveBufferToS3 } = require('@librechat/api');
      if (typeof saveBufferToS3 !== 'function') {
        return url;
      }
      const newUrl = await saveBufferToS3({
        userId: String(this.userId),
        buffer,
        fileName: `kade-ref-trim-${Date.now()}.wav`,
        basePath: 'audios',
      });
      if (newUrl) {
        logger.info(`[FalAI] ${dur > 29.5 ? `trimmed reference clip ${dur.toFixed(1)}s -> 29s` : 'made a WAV copy of a reference clip'} for Seed Audio`);
        return newUrl;
      }
      return url;
    } catch (e) {
      logger.warn('[FalAI] reference trim skipped:', e.message);
      return url;
    } finally {
      try {
        if (tmpIn && fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn);
      } catch (e) {
        void e;
      }
      try {
        if (tmpOut && fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
      } catch (e) {
        void e;
      }
    }
  }

  /**
   * generate_audio — Seed Audio on fal, synchronous. Dec 9 2026: Seed Audio 1.5
   * (bytedance/seed-audio-1.5/text-to-audio) makes every clip that has a quoted line to
   * perform; a clip with no quoted line, a preset voice, or "my last clip" to extend or edit
   * is still made by 1.0 (bytedance/seed-audio-1.0), the only one of the two that can.
   * services/kadeSeedAudio.js picks, and KADE_SEED_AUDIO_MODEL=1.0 sends everything back.
   */
  /* ── Part 119.9 (Sep 3 2026): Scenema Audio narration via the bridge's job
   * lane (/audio/scenema). The bridge owns the caps, the RunPod submit, the
   * poll, the gallery asset and the phone tap; this tool only builds the
   * script and hands it over, then reads the state back on request. ── */
  bridgeBase() {
    return (process.env.BRIDGE_URL || 'https://kade-ai-bridge-production.up.railway.app').replace(/\/$/, '');
  }

  static escapeXml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  buildSpeak(data) {
    const raw = String(data.prompt || '').trim();
    if (/<speak[\s>]/i.test(raw)) return raw;
    const voice = String(data.voice_description || 'Warm, clear adult woman with a natural American accent. Unhurried and kind.').trim();
    const gender = data.gender === 'male' ? 'male' : 'female';
    const attrs = [`voice="${FalAI.escapeXml(voice)}"`, `gender="${gender}"`];
    if (data.scene) attrs.push(`scene="${FalAI.escapeXml(String(data.scene).slice(0, 200))}"`);
    if (data.shot && ['closeup', 'wide', 'scene'].includes(data.shot)) attrs.push(`shot="${data.shot}"`);
    return `<speak ${attrs.join(' ')}>\n${FalAI.escapeXml(raw)}\n</speak>`;
  }

  async generateNarration(data) {
    if (!data.prompt) return 'prompt is required for generate_narration — the words to perform (plain text, or compatible <speak> screenplay XML for AuK).';
    const secret = process.env.BRIDGE_SECRET;
    if (!secret) return 'Narration is not configured on this server (BRIDGE_SECRET missing).';
    const prompt = this.buildSpeak(data);
    if (prompt.length > 4000) {
      return `That script is ${prompt.length} characters; the cap per render is 4,000 (about 600 spoken words). Split it into parts and render them one after another.`;
    }
    const { urls: refUrls } = await this.resolveAudioRefs(data);
    const body = {
      secret,
      userId: String(this.userId),
      agentId: this.req?.body?.agent_id || this.req?.body?.agentId || '',
      agentName: this.req?.body?.agentName || 'Kade-AI',
      prompt,
    };
    if (refUrls[0]) body.reference_voice_url = refUrls[0];
    if (data.shot === 'wide' || data.shot === 'scene' || /shot="(wide|scene)"/i.test(prompt)) body.background_sfx = true;
    if (Number.isInteger(data.seed)) body.seed = data.seed;
    let r;
    try {
      r = await axios.post(`${this.bridgeBase()}/audio/scenema/start`, body, { timeout: 20000 });
    } catch (e) {
      const msg = e?.response?.data?.error || e.message;
      if (!e?.response || e.response.status >= 500) {
        return `The narration start could not be confirmed: ${msg}. It may already be queued. Call check_narration before offering another render; do not start another automatically.`;
      }
      return `Could not start the narration: ${msg}`;
    }
    const est = r.data?.estimate || {};
    const secs = est.audioSeconds || 0;
    const len = secs >= 60 ? `${Math.floor(secs / 60)} min ${secs % 60} s` : `${secs} s`;
    return (
      `Narration queued (job ${r.data.jobId}). About ${len} of audio from ${est.words || '?'} words; rendering takes roughly ${Math.round((est.renderSeconds || 120) / 60)} minute(s), longer if the GPU has to wake up. ` +
      `Estimated cost about $${(await this.userPrice(est.costUSD)).toFixed(2)}. ` +
      `${refUrls[0] ? 'Cloning the reference clip. ' : ''}` +
      'Check My Creations when it is ready; a notification depends on their settings. Call check_narration on their next message instead of submitting another render.'
    );
  }

  async checkNarration(data) {
    const secret = process.env.BRIDGE_SECRET;
    if (!secret) return 'Narration is not configured on this server (BRIDGE_SECRET missing).';
    const q = new URLSearchParams({ secret, userId: String(this.userId) });
    if (data.job_id) q.set('jobId', String(data.job_id));
    let r;
    try {
      r = await axios.get(`${this.bridgeBase()}/audio/scenema/status?${q}`, { timeout: 15000 });
    } catch (e) {
      if (e?.response?.status === 404) return data.job_id
        ? 'That narration job could not be found for this user. It may have expired. Check My Creations before ordering another render.'
        : 'No recent narration job could be found for this user. Check My Creations for older audio.';
      return `Could not read the narration state: ${e?.response?.data?.error || e.message}`;
    }
    const j = r.data || {};
    if (j.userId !== String(this.userId) || (data.job_id && j.id !== String(data.job_id))) {
      return 'That narration job could not be verified for this user. No result was returned.';
    }
    if (j.state === 'done' && j.result?.url) {
      const d = Math.round(j.result.durationS || 0);
      const mmss = `${Math.floor(d / 60)}:${String(d % 60).padStart(2, '0')}`;
      return `Narration ${j.id} is ready: ${mmss} of audio, cost $${(await this.userPrice(j.costUSD)).toFixed(2)}. Play it: [Play the audio](${j.result.url}) — it is also saved in My Creations.`;
    }
    if (j.state === 'failed') return `Narration ${j.id} failed: ${j.error || 'unknown error'}. This status does not confirm the final provider charge. Check My Creations and usage before choosing another render.`;
    if (j.state === 'cancelled') return `Narration ${j.id} was cancelled.`;
    const wait = j.wait?.spoken ? ` ${j.wait.spoken}` : '';
    return `Narration ${j.id} is ${j.state} (started ${j.createdAt}).${wait} Check this job again later; do not submit a replacement while it is waiting or rendering.`;
  }

  async generateAudio(data) {
    if (!data.prompt) return 'prompt is required for generate_audio.';
    const fullPrompt = String(data.prompt);
    const { urls: refUrls, note: refNote, recent } = await this.resolveAudioRefs(data, { wavOrMp3: true });
    const hasRefsOrImage = refUrls.length > 0 || !!data.image_url;
    /* Dec 9 2026: which Seed Audio makes this clip (1.5, or 1.0 for what only 1.0 can do). */
    const plan = this.audioPlan(fullPrompt, data, refUrls, recent);
    const takeChars = plan.model.takeChars;
    // A prompt over the 2,048-char cap for one take is AUTO-SPLIT into parts and
    // each is generated, so the caller always gets audio instead of a dead-end
    // error (only when there are no reference clips/image to keep semantics).
    // Dec 9 2026: Seed Audio 1.5 itself reads 10,000 characters, but one take here is
    // still 2,048: a longer take has never been timed against the 180-second wait in
    // _genOneAudio, and a take that outlives the wait can be billed with nothing to show.
    if (fullPrompt.length > takeChars && !hasRefsOrImage) {
      return await this.generateAudioParts(fullPrompt, data, plan);
    }
    if (fullPrompt.length > takeChars) {
      return (
        "That audio prompt is over the 2,048-character limit for one Seed Audio clip and can't be auto-split " +
        'because it uses reference audio/image. Shorten it to one ~2-minute piece, or drop the references.'
      );
    }
    /* The most this take can cost. It was a flat $0.375 (two minutes of 1.0, all 1.0 can
     * make). 1.5 can make a longer clip when the prompt asks for one, so the hold follows
     * what was asked: two minutes as before ($0.30 on 1.5), up to six minutes ($0.90) when
     * the prompt itself names a longer length. */
    const blocked = await this.checkBudget(seedGateUSD(fullPrompt, plan.model));
    if (blocked) return blocked;
    const res = await this._genOneAudio(fullPrompt, data, refUrls, plan);
    if (!res) return `${plan.model.name} returned no clip. Try rewording the prompt.`;
    const mmss = `${Math.floor(res.seconds / 60)}:${String(res.seconds % 60).padStart(2, '0')}`;
    const notePrefix = refNote ? `${refNote}\n\n` : '';
    return (
      `${notePrefix}[Play the audio](${res.url})\n\n` +
      `${plan.model.name} clip — ${mmss} long (~$${(await this.userPrice(res.costUSD)).toFixed(3)}). It plays right here in the chat, ` +
      "and it's saved to your gallery at /my-creations." +
      this.audioPlanNote(plan)
    );
  }

  /**
   * Dec 9 2026: the Seed Audio model for one clip. 1.5, unless the clip is one only 1.0 can
   * make: a preset voice that would really be sent, no quoted line to perform, or "my last
   * clip" to extend or edit (1.5 only uses a clip as a voice reference).
   */
  audioPlan(promptText, data, refUrls, recent) {
    const clips = (refUrls && refUrls.length) || 0;
    const image = !clips && !!data.image_url;
    const voice = !clips && !image && data.voice && AUDIO_VOICES.includes(data.voice) ? data.voice : null;
    const plan = seedPlan({ prompt: promptText, voice, clips, image });
    /* The same switch that keeps the other two on 1.0 keeps this one there. */
    const keeps = seedPlan({ prompt: '' }).model.version === '1.0';
    if (recent && clips && plan.model.version !== '1.0' && keeps) return { model: SEED_MODELS['1.0'], why: 'edit' };
    return plan;
  }

  /** One plain sentence when a clip was made by the older model, so the price heard is the price paid. */
  audioPlanNote(plan) {
    if (plan.model.version !== '1.0' || plan.why === 'switch') return '';
    const why =
      plan.why === 'preset'
        ? 'it uses a preset voice, and Seed Audio 1.5 has none'
        : plan.why === 'edit'
          ? 'it works on an existing clip, and Seed Audio 1.5 only uses a clip as a voice reference'
          : 'the prompt has no quoted line to speak or sing, and Seed Audio 1.5 needs one';
    return ` (Made with the older Seed Audio 1.0 because ${why}. The cost shown is at 1.0's price.)`;
  }

  /** One Seed Audio generation -> { url, seconds, costUSD } or null. Logs usage + gallery. */
  async _genOneAudio(promptText, data, refUrls, plan = this.audioPlan(promptText, data, refUrls, false)) {
    /* Part 180.4: the engine's best by default — 48 kHz always, WAV unless
     * the caller asks for 'low' (a 48 kHz MP3) or names a format. Neither
     * changes the price (billed by duration). */
    const hq = !(data.audio_quality === 'low' || data.audio_quality === false);
    const explicitFmt = ['mp3', 'wav', 'pcm', 'ogg_opus'].includes(data.output_format)
      ? data.output_format
      : null;
    const body = {
      prompt: promptText,
      output_format: explicitFmt || (hq ? 'wav' : 'mp3'),
      sample_rate: 48000,
    };
    if (typeof data.volume === 'number' && data.volume >= 0.5 && data.volume <= 2) {
      body.volume = data.volume;
    }
    if (typeof data.speed === 'number' && data.speed >= 0.5 && data.speed <= 2) {
      body.speed = data.speed;
    }
    if (Number.isInteger(data.pitch) && data.pitch >= -12 && data.pitch <= 12) {
      body.pitch = data.pitch;
    }
    if (refUrls && refUrls.length > 0) {
      body.audio_urls = refUrls;
    } else if (data.image_url) {
      body.image_url = await this.absoluteResign(data.image_url);
    } else if (data.voice && AUDIO_VOICES.includes(data.voice)) {
      body.voice = data.voice;
    }
    /* Dec 9 2026: the address is the planned model's. seedBody leaves out what 1.5 does not
     * have (voice, multilingual) and turns @Audio1 into 1.5's own wording, "reference 1". */
    const model = plan.model;
    const r = await axios.post(seedUrl(model), seedBody(model, body), {
      headers: this.headers(),
      timeout: 180000,
    });
    const audio = r.data?.audio;
    if (!audio?.url) return null;
    const seconds = Math.max(1, Math.round(Number(audio.duration) || 0));
    const costUSD = this.audioCost(seconds, model);
    this.logUsage('fal_audio', seconds, 'seconds', costUSD, {
      model: model.usageModel,
      ...(plan.why ? { keptOn: plan.why } : {}),
      refs: (refUrls && refUrls.length) || 0,
      format: body.output_format,
      sampleRate: body.sample_rate,
    });
    logKadeAsset({
      userId: this.userId,
      kind: 'audio',
      service: 'fal_audio',
      url: audio.url,
      prompt: promptText,
      model: model.usageModel,
      costUSD,
      metadata: { seconds, refs: (refUrls && refUrls.length) || 0 },
    }).catch(() => {});
    return { url: audio.url, seconds, costUSD };
  }

  /** Split a long audio script into <=maxLen chunks at paragraph/sentence breaks. */
  splitAudioPrompt(text, maxLen) {
    const parts = [];
    let rest = String(text).trim();
    while (rest.length > maxLen) {
      let cut = rest.lastIndexOf('\n\n', maxLen);
      if (cut < maxLen * 0.5) cut = rest.lastIndexOf('\n', maxLen);
      if (cut < maxLen * 0.5) {
        const seg = rest.slice(0, maxLen);
        cut = Math.max(seg.lastIndexOf('." '), seg.lastIndexOf('. '), seg.lastIndexOf('! '), seg.lastIndexOf('? '));
        cut = cut > maxLen * 0.5 ? cut + 1 : maxLen;
      }
      parts.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) parts.push(rest);
    return parts;
  }

  /**
   * Long text-to-audio prompt -> split into parts and generate each (bounded by
   * MAX_PARTS + a wall-clock deadline), returning all playable links. Parts 2+
   * carry a continuity lead-in so Seed Audio keeps the same voices/mood/bed.
   */
  async generateAudioParts(fullPrompt, data, plan = this.audioPlan(fullPrompt, data, [], false)) {
    const MAX_PARTS = 4;
    const chunks = this.splitAudioPrompt(fullPrompt, 1850);
    const wantAll = !!data.long_form;
    const planned = wantAll ? Math.min(chunks.length, MAX_PARTS) : 1;
    /* Dec 9 2026: one model for the whole script, so its parts never change voice halfway.
     * If any part to be made has no quoted line of its own (a long quote cut in two, plain
     * prose to read), the whole script stays on 1.0, which reads it the way it always did. */
    if (plan.model.version !== '1.0' && chunks.slice(0, planned).some((c) => seedPlan({ prompt: c }).model.version === '1.0')) {
      plan = { model: SEED_MODELS['1.0'], why: 'no-words' };
    }
    /* This held a flat $0.15 a part, less than a full part ever cost ($0.375 on 1.0). It now
     * holds two minutes at the planned model's price for each part: $0.30 on 1.5. */
    const blocked = await this.checkBudget(seedCost(120, plan.model) * planned);
    if (blocked) return blocked;
    const CONT =
      '[Continuation of the same audio piece - keep the same voices, mood, pacing, and background sound bed.] ';
    const deadline = Date.now() + 150000;
    const links = [];
    let totalSec = 0;
    let totalCost = 0;
    let made = 0;
    for (let i = 0; i < planned; i++) {
      if (i > 0 && Date.now() > deadline) break;
      const chunk = i === 0 ? chunks[i] : (CONT + chunks[i]).slice(0, plan.model.takeChars);
      let res = null;
      try {
        res = await this._genOneAudio(chunk, data, [], plan);
      } catch (e) {
        logger.warn('[FalAI] audio part failed:', e.message);
      }
      if (!res) {
        if (i === 0) {
          return `${plan.model.name} could not generate the first part. Try rewording the opening of the prompt.`;
        }
        break;
      }
      made += 1;
      const mm = `${Math.floor(res.seconds / 60)}:${String(res.seconds % 60).padStart(2, '0')}`;
      links.push(wantAll ? `[Play Part ${i + 1}](${res.url}) - ${mm}` : `[Play the audio](${res.url})`);
      totalSec += res.seconds;
      totalCost += res.costUSD;
    }
    const totalMM = `${Math.floor(totalSec / 60)}:${String(totalSec % 60).padStart(2, '0')}`;
    if (!wantAll) {
      // ONE clip is the default now: make the first ~2-min part and OFFER the rest,
      // instead of surprising the user with a pile of clips from one script.
      return (
        `${links[0]}\n\n` +
        `${plan.model.name} clip - ${totalMM} (~$${(await this.userPrice(totalCost)).toFixed(3)}), saved to your gallery at /my-creations.${this.audioPlanNote(plan)}\n\n` +
        `Heads up: your script ran longer than one 2-minute clip (about ${chunks.length} parts' worth), so I made just the FIRST part. Want the rest? Say "continue" and I'll pick up from here, or "make the whole thing" and I'll generate every part at once.`
      );
    }
    const leftover = chunks.length - made;
    const more =
      leftover > 0
        ? ` Your script was long enough for ${chunks.length} parts; I generated the first ${made} - say "continue" for the rest.`
        : '';
    return (
      `You asked for the full piece, so I split it into ${made} part${made > 1 ? 's' : ''} and generated ${made > 1 ? 'them all' : 'it'}:\n\n` +
      `${links.join('\n')}\n\n` +
      `Total ~${totalMM}, about $${(await this.userPrice(totalCost)).toFixed(2)}. All saved to your gallery at /my-creations - play them in order, or ask me to stitch them into one track.${more}${this.audioPlanNote(plan)}`
    );
  }

  /**
   * The yes rule for a paid song (Nov 10 2026, services/kadeSpendGate.js). The first ask in a
   * conversation only records the price and tells the character to say it and ask; a later reply
   * whose own message from the person is a plain yes makes the song, once. Every refusal says
   * plainly that nothing was made. The yes rule has no off switch (Nov 11 2026, card 1);
   * KADE_SONG_ONCE_PER_TURN=0 still lifts the one-song-per-reply limit.
   * @returns {Promise<{ refusal: string | null, release: () => Promise<void> }>}
   */
  async songYesGate(engine, estUSD, engLabel) {
    const none = { refusal: null, release: async () => {} };
    let price = '';
    try {
      const usd = await this.userPrice(estUSD);
      price = usd < 1 ? `about ${Math.max(1, Math.round(usd * 100))} cents` : `about $${usd.toFixed(2)}`;
    } catch (_) {
      price = `about $${Number(estUSD).toFixed(2)} before their account's rate`;
    }
    let out;
    try {
      const { songGate } = require('~/server/services/kadeSpendGate');
      out = await songGate({
        req: this.req,
        userId: this.userId,
        engine,
        estUSD,
        agentName: this.agentName || this.req?.body?.agentName,
      });
    } catch (e) {
      logger.warn('[FalAI] song yes check failed closed: ' + (e && e.message));
      return {
        ...none,
        refusal:
          'NOT MADE, and nothing was charged: the price check had a problem. Tell them plainly that the song did not start, and offer to try again in a minute.',
      };
    }
    if (out.ok) return { refusal: null, release: out.release };
    const NOT = 'NOT MADE, and nothing was charged.';
    const words = {
      quoted:
        `NOT MADE YET, and nothing was charged. A ${engLabel} song costs them ${price}. Tell them that price in one plain sentence and ask if they want it. ` +
        'When their next message says yes, call generate_song again with the same style and lyrics. Do not say the song is being made.',
      'not-approved':
        `NOT MADE YET, and nothing was charged. Their last message is not a plain yes to the price (${price} for a ${engLabel} song). ` +
        'Say the price again and ask for a plain yes. Do not say the song is being made.',
      replay:
        `NOT MADE YET, and nothing was charged. This reply is a retry of an earlier one, so their message is an old one sent again and cannot count as a new yes. ` +
        `Say the price again (${price} for a ${engLabel} song) and ask for a fresh yes. Do not say the song is being made.`,
      'turn-limit': `${NOT} One paid song per reply, and this reply already has one. If they want another, tell them the price (${price}) and ask.`,
      voice:
        `${NOT} A paid song cannot be started from a call yet, because the yes to the price cannot be checked here. ` +
        'Say that kindly in one short sentence, and tell them they can ask you for the song in the text chat.',
      hidden: `${NOT} A background job cannot buy a song. Say in your message that the song still needs their yes, and what it costs (${price}).`,
      unavailable: `${NOT} Songs are not available from here. Tell them plainly.`,
    };
    return { ...none, refusal: words[out.reason] || words.unavailable };
  }

  /**
   * generate_song — full MUSIC with sung vocals from a style brief + lyrics.
   * Engines: 'lyria3_pro' (Google Lyria 3 Pro, default) and 'minimax'
   * (MiniMax Music 2.6). Both are fal QUEUE jobs (~60-150s), so this submits
   * and polls in-call, then returns a playable link. Flat-priced per song;
   * usage + gallery are logged on SUCCESS only, so there is nothing to refund.
   */
  async generateSong(data) {
    const style = String(data.prompt || '').trim();
    if (!style) {
      return 'generate_song needs a prompt describing the STYLE — genre, mood, tempo, instrumentation, and vocal type (e.g. "moody R&B ballad, 70 BPM, warm female vocal, Rhodes and soft drums"). Put the words to sing in "lyrics".';
    }
    const engine = data.engine === 'minimax' ? 'minimax' : 'lyria3_pro';
    const instrumental = data.instrumental === true;
    const lyrics = typeof data.lyrics === 'string' ? data.lyrics.trim() : '';
    let model, body, estUSD, modelName, engLabel;
    if (engine === 'minimax') {
      model = FAL_MODELS.song_minimax;
      modelName = 'minimax-music-2.6';
      engLabel = 'MiniMax Music 2.6';
      estUSD = 0.15;
      /* July 13 2026 (Kade: "Muse is having issues creating a minimax track"):
       * fal's v2.6 schema enforces prompt 10-2000 chars and lyrics <= 3500 —
       * a full Lyric song with every chorus written out sails past 3500 and
       * the job is rejected before it starts. Check UP FRONT with an
       * actionable message instead of relaying fal's raw validation error. */
      if (style.length < 10) {
        return 'MiniMax needs a fuller style description (at least 10 characters) — genre, mood, tempo, vocal type.';
      }
      if (lyrics && lyrics.length > 3500) {
        return (
          `MiniMax Music caps lyrics at 3,500 characters and this song is ${lyrics.length}. ` +
          /* Nov 12 2026 craft review: the old hint advised writing "[Chorus] (repeat)", which an engine may sing as
           * words. KADE_LYRIC_CRAFT_NOV12=0 puts the old hint back. */
          (process.env.KADE_LYRIC_CRAFT_NOV12 === '0'
            ? 'Trim it — the usual wins are writing repeated choruses as [Chorus] (repeat) instead of pasting them in full, or dropping a verse — ' +
              "or switch engine to 'lyria3_pro', which handles longer lyric sheets. Tell the user which you're doing."
            : 'Trim it: drop a verse or the bridge, or shorten the outro. Keep every chorus written out in full, because the engine may sing a repeat mark aloud. ' +
              "Or switch engine to 'lyria3_pro', which handles longer lyric sheets. Tell the user which you're doing.")
        );
      }
      body = { prompt: style.slice(0, 2000) };
      if (instrumental) {
        body.is_instrumental = true;
      } else if (lyrics) {
        body.lyrics = lyrics;
      } else {
        body.lyrics_optimizer = true;
      }
    } else {
      model = FAL_MODELS.song_lyria;
      modelName = 'lyria-3-pro';
      engLabel = 'Lyria 3 Pro';
      estUSD = 0.08;
      let p = style;
      if (!instrumental && lyrics) {
        p += `\n\nLyrics:\n${lyrics}`;
      }
      body = { prompt: p };
      const neg = [];
      if (data.negative_prompt) neg.push(String(data.negative_prompt));
      if (instrumental) neg.push('vocals, singing, spoken word');
      if (neg.length) body.negative_prompt = neg.join(', ');
      if (data.image_url) body.image_url = await this.absoluteResign(data.image_url);
    }

    const blocked = await this.checkBudget(estUSD);
    if (blocked) return blocked;

    /* KADE Nov 10 2026 (the money review): a song is paid for, so it needs a price the person
     * heard in an earlier reply and their own plain yes, and a reply makes at most one. */
    const gate = await this.songYesGate(engine, estUSD, engLabel);
    if (gate.refusal) return gate.refusal;

    let submit;
    try {
      submit = await axios.post(`https://queue.fal.run/${model}`, body, {
        headers: this.headers(),
        timeout: 30000,
      });
    } catch (e) {
      /* Nothing was spent: their yes stands for one more try. */
      await gate.release();
      const detail = e?.response?.data ? JSON.stringify(e.response.data).slice(0, 300) : e.message;
      return `fal did not accept the ${engLabel} song job: ${detail}. Try adjusting the style or lyrics.`;
    }
    const requestId = submit.data?.request_id;
    const statusUrl = submit.data?.status_url;
    const responseUrl = submit.data?.response_url;
    if (!requestId || !statusUrl || !responseUrl) {
      return 'fal did not return a song job id. Try again in a moment.';
    }

    const deadline = Date.now() + 180000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 6000));
      let st;
      try {
        st = await axios.get(statusUrl, { headers: this.headers(), timeout: 15000 });
      } catch (e) {
        logger.warn('[FalAI] song poll error:', e.message);
        continue;
      }
      const status = st.data?.status;
      if (status === 'COMPLETED') {
        let out;
        try {
          out = await axios.get(responseUrl, { headers: this.headers(), timeout: 25000 });
        } catch (e) {
          return `The song finished but the result could not be fetched: ${e.message}. Try again.`;
        }
        const a = out.data?.audio;
        const url = (a && a.url) || out.data?.audio_url || (typeof a === 'string' ? a : null);
        if (!url) {
          return `The song finished but no audio URL came back. Raw: ${JSON.stringify(out.data).slice(0, 200)}`;
        }
        let seconds = Number(a && a.duration) || 0;
        if (!seconds && typeof out.data?.lyrics === 'string') {
          const m = out.data.lyrics.match(/duration_secs?:\s*([\d.]+)/i);
          if (m) seconds = Math.round(parseFloat(m[1]));
        }
        const lenStr = seconds
          ? ` — ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} long`
          : '';
        this.logUsage('fal_song', 1, 'songs', estUSD, { engine, model: modelName, requestId });
        logKadeAsset({
          userId: this.userId,
          kind: 'audio',
          service: 'fal_song',
          url,
          prompt: lyrics ? `${style}\n\n[lyrics]\n${lyrics}` : style,
          model: modelName,
          costUSD: estUSD,
          metadata: { engine, seconds, instrumental },
        }).catch(() => {});
        return (
          `[Play the song](${url})\n\n` +
          `${engLabel} song${lenStr} (~$${(await this.userPrice(estUSD)).toFixed(2)}). It plays right here in the chat, ` +
          "and it's saved to your gallery at /my-creations."
        );
      }
      if (status === 'FAILED') {
        /* Surface fal's actual failure reason when it offers one. */
        let detail = '';
        try {
          const out = await axios.get(responseUrl, { headers: this.headers(), timeout: 15000 });
          detail = JSON.stringify(out.data?.detail || out.data?.error || '').slice(0, 220);
        } catch { /* best effort */ }
        return `The ${engLabel} song job failed on fal — no charge.${detail && detail !== '""' ? ` fal says: ${detail}.` : ''} Offer to try again or tweak the style/lyrics.`;
      }
    }
    return (
      `The ${engLabel} song is taking longer than usual to render (request id ${requestId}); no charge was logged. ` +
      'You cannot follow up on your own, so tell the user warmly to send any message in a minute ' +
      "(just 'ready?') and re-run the same request — it usually lands the second time."
    );
  }

  videoPricing(quality, seconds, audio) {
    if (quality === 'premium') return seconds * (audio === false ? 0.10 : 0.15);
    return seconds * (audio ? 0.126 : 0.084);
  }

  /** Shared submit + in-call poll for all queue video jobs. */
  async submitAndPollVideo({ model, body, quality, seconds, audio, estUSD, prompt, modelName, extraMeta, sourceNote }) {
    const notePrefix = sourceNote ? `${sourceNote}\n\n` : '';
    const submit = await axios.post(`https://queue.fal.run/${model}`, body, {
      headers: this.headers(),
      timeout: 30000,
    });
    const requestId = submit.data?.request_id;
    const statusUrl = submit.data?.status_url;
    const responseUrl = submit.data?.response_url;
    if (!requestId) return 'fal.ai did not accept the video job. Try again.';

    this.logUsage('fal_video', seconds, 'seconds', estUSD, {
      model: modelName,
      requestId,
      audio,
      ...(extraMeta || {}),
    });

    // Poll in-call for up to ~150s — Kling standard 5s clips usually finish inside this.
    const deadline = Date.now() + 150000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 6000));
      try {
        const st = await axios.get(statusUrl, { headers: this.headers(), timeout: 15000 });
        if (st.data?.status === 'COMPLETED') {
          const out = await axios.get(responseUrl, { headers: this.headers(), timeout: 20000 });
          const url = out.data?.video?.url || out.data?.videos?.[0]?.url;
          if (url) {
            logKadeAsset({
              userId: this.userId,
              kind: 'video',
              service: 'fal_video',
              url,
              prompt,
              model: modelName,
              costUSD: estUSD,
              metadata: { requestId, seconds, audio, ...(extraMeta || {}) },
            }).catch(() => {});
            return `${notePrefix}[Watch the video](${url})\n\n${seconds}s ${quality} clip (~$${(await this.userPrice(estUSD)).toFixed(2)}) — it plays right in the chat, and it's saved to your gallery at /my-creations.`;
          }
          return `The video finished but no URL came back. Raw: ${JSON.stringify(out.data).slice(0, 300)}`;
        }
        if (st.data?.status === 'FAILED') {
          const refunded = await this.refundVideoCharge(requestId, 'fal render FAILED');
          return (
            'Video generation failed on fal.ai.' +
            (refunded ? " The estimated charge was removed from the user's tab — no cost." : '') +
            ' Offer to try again or adjust the request.'
          );
        }
      } catch (e) {
        const httpStatus = e?.response?.status;
        const detail = e?.response?.data ? JSON.stringify(e.response.data).slice(0, 300) : '';
        if (httpStatus && httpStatus >= 400 && httpStatus < 500) {
          /* fal validates lazily: the queue ACCEPTS a doomed job, then every
             status poll 4xxes (July 3: file_too_large on a 14.5MB source).
             Bail out honestly instead of pretending it's still rendering. */
          const refunded = await this.refundVideoCharge(requestId, `fal validation error ${httpStatus}`);
          const friendly = /file_too_large/.test(detail)
            ? 'fal rejected the source image as too large (over 10MB).'
            : `fal rejected the job (${httpStatus}): ${detail || e.message}.`;
          return (
            friendly +
            (refunded ? " The estimated charge was removed from the user's tab — no cost." : '') +
            ' Just try the same request again — oversized sources are auto-shrunk now.'
          );
        }
        logger.warn('[FalAI] poll error:', e.message);
      }
    }
    return (
      `${notePrefix}The video is still rendering (request_id: ${requestId}, quality: ${quality}). ` +
      `Estimated cost ~$${(await this.userPrice(estUSD)).toFixed(2)} was logged (auto-refunded if the render fails). ` +
      'IMPORTANT: you cannot post a follow-up message on your own after this turn ends — do NOT promise to "ping" or "check back". ' +
      "End your reply by telling the user the video is cooking and to send any message in about 2 minutes (even just 'ready?'). " +
      'On the user\'s NEXT message, call check_video with this request_id FIRST and deliver the video before anything else.'
    );
  }

  async generateVideo(data) {
    if (!data.prompt) return 'prompt is required for generate_video.';
    const quality = data.quality === 'premium' ? 'premium' : 'standard';
    const model = FAL_MODELS[`video_${quality}`];
    let body;
    let seconds;
    const audio = typeof data.audio === 'boolean' ? data.audio : quality === 'premium';
    if (quality === 'premium') {
      seconds = [4, 6, 8].includes(data.duration_seconds) ? data.duration_seconds : 8;
      body = {
        prompt: data.prompt,
        duration: `${seconds}s`,
        aspect_ratio: data.aspect_ratio || '16:9',
        generate_audio: audio,
        resolution: '1080p',
      };
    } else {
      seconds = data.duration_seconds === 10 ? 10 : 5;
      body = {
        prompt: data.prompt,
        duration: String(seconds),
        aspect_ratio: data.aspect_ratio || '16:9',
        generate_audio: audio,
      };
    }
    const estUSD = Math.round(this.videoPricing(quality, seconds, audio) * 100) / 100;
    const blocked = await this.checkBudget(estUSD);
    if (blocked) return blocked;
    return this.submitAndPollVideo({
      model,
      body,
      quality,
      seconds,
      audio,
      estUSD,
      prompt: data.prompt,
      modelName: quality === 'premium' ? 'veo-3.1-fast' : 'kling-3.0-standard',
    });
  }

  /**
   * animate_image — Kling 3.0 image-to-video. If no image_url is given, the
   * user's most recent generated IMAGE from their gallery is used (the "Lux
   * shoots it, Rio animates it" flow). Stored gallery URLs that are S3-signed
   * get re-signed if stale; site-relative paths are made absolute.
   */
  async resolveSourceImage(imageUrl) {
    let src = imageUrl && String(imageUrl).trim();
    let source = 'explicit-url';
    let label = 'the image URL that was provided';
    if (!src) {
      // 1st choice: an image the user ATTACHED/UPLOADED recently (last hour) —
      // "here's my dog, make him wag" — the model can't quote attachment URLs,
      // so we look them up ourselves.
      try {
        const File = mongoose.models.File;
        if (File) {
          const upload = await File.findOne({
            user: new mongoose.Types.ObjectId(String(this.userId)),
            type: /^image\//,
            context: 'message_attachment',
            /* 24h, not 1h — "the picture I uploaded earlier" (July 3 slinky
               incident: a 2h-old photo silently lost to a gallery fallback). */
            createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
          })
            .sort({ createdAt: -1 })
            .lean();
          if (upload?.filepath) {
            src = String(upload.filepath);
            source = 'recent-upload';
            label = upload.filename
              ? `the photo the user uploaded ("${String(upload.filename).slice(0, 60)}")`
              : 'the photo the user uploaded';
          }
        }
      } catch (e) {
        logger.warn('[FalAI] upload lookup failed:', e.message);
      }
    }
    if (!src) {
      // 2nd choice: the user's newest generated image from their gallery.
      const latest = await KadeAsset.findOne({
        user: new mongoose.Types.ObjectId(String(this.userId)),
        kind: 'image',
      })
        .sort({ createdAt: -1 })
        .lean();
      if (!latest?.url) {
        return { error: 'NO_IMAGE' };
      }
      src = String(latest.url);
      source = 'gallery-latest';
      label = latest.description
        ? `the user's newest gallery image ("${String(latest.description).slice(0, 70)}…")`
        : "the user's newest gallery image";
    }
    if (!/^https?:\/\//i.test(src)) {
      const base = (process.env.DOMAIN_SERVER || 'https://kademurdock.com').replace(/\/$/, '');
      src = base + (src.startsWith('/') ? src : '/' + src);
    }
    try {
      const { needsRefresh, getNewS3URL } = require('@librechat/api');
      if (
        typeof needsRefresh === 'function' &&
        typeof getNewS3URL === 'function' &&
        /[?&]X-Amz-/.test(src) &&
        needsRefresh(src, 300)
      ) {
        src = await getNewS3URL(src);
      }
    } catch (e) {
      logger.warn('[FalAI] source image re-sign skipped:', e.message);
    }
    return { src, source, label };
  }

  /**
   * fal validates start images only AFTER the queue accepts the job (July 3
   * slinky incident: a 14.5MB gallery PNG "submitted" fine, then every poll
   * died with file_too_large while the charge stayed logged). Pre-check the
   * size; auto-shrink oversized sources to a <2MB JPEG hosted on our S3.
   */
  async ensureFalSizedImage(src) {
    const FAL_MAX = 10 * 1024 * 1024;
    let tooBig = false;
    try {
      const head = await axios.head(src, { timeout: 12000, maxRedirects: 3 });
      const len = Number(head.headers?.['content-length'] || 0);
      tooBig = len > FAL_MAX * 0.92;
    } catch (e) {
      logger.warn('[FalAI] source size pre-check skipped:', e.message);
      return { src };
    }
    if (!tooBig) return { src };
    try {
      const sharp = require('sharp');
      const { saveBufferToS3 } = require('@librechat/api');
      const img = await axios.get(src, {
        responseType: 'arraybuffer',
        timeout: 30000,
        maxContentLength: 80 * 1024 * 1024,
      });
      const buffer = await sharp(Buffer.from(img.data))
        .rotate()
        .resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 85 })
        .toBuffer();
      const url = await saveBufferToS3({
        userId: String(this.userId),
        buffer,
        fileName: `kade-anim-src-${Date.now()}.jpg`,
        basePath: 'images',
      });
      if (url) {
        logger.info('[FalAI] oversized source image auto-shrunk for fal');
        return { src: url, shrunk: true };
      }
    } catch (e) {
      logger.warn('[FalAI] source image shrink failed:', e.message);
    }
    return { error: 'TOO_BIG' };
  }

  /**
   * One-time compensating entry when a logged render never delivered — finds
   * the original charge by request id and mirrors it negative. Idempotent, and
   * (Part 295 review) atomic: two parallel check_video calls for one failed
   * render refund it once (kadeUsage.refundUsageOnce claims the original row).
   */
  async refundVideoCharge(requestId, reason) {
    try {
      return await refundUsageOnce({ userId: this.userId, service: 'fal_video', requestId, reason });
    } catch (e) {
      logger.warn('[FalAI] refund attempt failed:', e.message);
      return false;
    }
  }

  async animateImage(data) {
    const resolved = await this.resolveSourceImage(data.image_url);
    if (resolved.error === 'NO_IMAGE') {
      return (
        'No image to animate: the user has no generated images in their gallery yet and no image_url was given. ' +
        'Suggest they generate a picture first (or paste a public image URL), then animate it.'
      );
    }
    const sized = await this.ensureFalSizedImage(resolved.src);
    if (sized.error === 'TOO_BIG') {
      return (
        `That source image (${resolved.label}) is over fal's 10MB limit and the automatic shrink failed — ` +
        'nothing was submitted or charged. Ask the user for a smaller image, or generate a fresh one and animate that.'
      );
    }
    const sourceNote =
      `Source: ${resolved.label}${sized.shrunk ? " (auto-shrunk to fit fal's 10MB limit)" : ''}. ` +
      'Tell the user which image is being animated; if it is not the one they meant, have them re-attach it.';
    const seconds = data.duration_seconds === 10 ? 10 : 5;
    const audio = data.audio === true;
    const estUSD = Math.round(this.videoPricing('standard', seconds, audio) * 100) / 100;
    const blocked = await this.checkBudget(estUSD);
    if (blocked) return blocked;
    const body = {
      prompt:
        data.prompt ||
        'Animate this image with natural, lifelike motion true to the scene. Keep the subject and style unchanged.',
      start_image_url: sized.src,
      duration: String(seconds),
      generate_audio: audio,
    };
    return this.submitAndPollVideo({
      model: FAL_MODELS.video_animate,
      body,
      quality: 'standard',
      seconds,
      audio,
      estUSD,
      prompt: data.prompt || 'animated from a still image',
      modelName: 'kling-3.0-i2v',
      sourceNote,
      extraMeta: { sourceImage: resolved.source, shrunk: sized.shrunk === true },
    });
  }

  async checkVideo(data) {
    if (!data.request_id) return 'request_id is required for check_video.';
    const quality = data.quality === 'premium' ? 'premium' : 'standard';
    const alias = QUEUE_ALIAS[`video_${quality}`];
    let st;
    try {
      st = await axios.get(`https://queue.fal.run/${alias}/requests/${data.request_id}/status`, {
        headers: this.headers(),
        timeout: 20000,
      });
    } catch (e) {
      const httpStatus = e?.response?.status;
      const detail = e?.response?.data ? JSON.stringify(e.response.data).slice(0, 300) : e.message;
      if (httpStatus && httpStatus >= 400 && httpStatus < 500) {
        const refunded = await this.refundVideoCharge(data.request_id, `fal validation error ${httpStatus}`);
        return (
          'That render never made it — fal rejected it (' +
          (/file_too_large/.test(detail) ? 'source image over the 10MB limit' : detail) +
          ').' +
          (refunded ? " The estimated charge was removed from the user's tab — no cost." : '') +
          ' Just re-run the request — oversized sources are auto-shrunk now. Do NOT re-check this request_id.'
        );
      }
      return `Couldn't reach fal to check (${detail}). Try check_video once more in a minute.`;
    }
    if (st.data?.status === 'COMPLETED') {
      const out = await axios.get(`https://queue.fal.run/${alias}/requests/${data.request_id}`, {
        headers: this.headers(),
        timeout: 20000,
      });
      const url = out.data?.video?.url || out.data?.videos?.[0]?.url;
      if (url) {
        logKadeAsset({
          userId: this.userId,
          kind: 'video',
          service: 'fal_video',
          url,
          prompt: data.prompt,
          model: quality === 'premium' ? 'veo-3.1-fast' : 'kling-3.0-standard',
          metadata: { requestId: data.request_id },
        }).catch(() => {});
        return `[Watch the video](${url})\n\nIt plays right in the chat, and it's saved to your gallery at /my-creations.`;
      }
      return `Finished but no URL in the response: ${JSON.stringify(out.data).slice(0, 300)}`;
    }
    if (st.data?.status === 'FAILED') {
      const refunded = await this.refundVideoCharge(data.request_id, 'fal render FAILED');
      return (
        'That video generation failed on fal.ai.' +
        (refunded ? " The estimated charge was removed from the user's tab — no cost." : '') +
        ' Offer to try again.'
      );
    }
    return (
      `Still rendering (status: ${st.data?.status || 'IN_PROGRESS'}). ` +
      'Do NOT keep polling in this turn and do NOT promise to check back on your own — ' +
      "tell the user it needs another minute and to send any message ('ready?') so you can fetch it, then call check_video first thing on their next message."
    );
  }
}

module.exports = FalAI;
