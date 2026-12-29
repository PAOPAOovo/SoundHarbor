var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// Bridge/memory.ts
var import_node_crypto = require("node:crypto");
var store = { deviceId: (0, import_node_crypto.randomBytes)(26).toString("hex").toUpperCase(), sessions: {} };
var restore = (s) => {
  if (s?.sessions && s.deviceId) store = s;
};
function snapshot() {
  return store;
}
var expired = /* @__PURE__ */ new Set();
var session = {
  deviceId: () => store.deviceId,
  get: (source) => store.sessions[source],
  set(source, cookie, profile) {
    store.sessions[source] = { cookie, profile, savedAt: Date.now() };
    expired.delete(source);
  },
  updateCookie(source, patch) {
    const s = this.get(source);
    if (s) Object.assign(s.cookie, Object.fromEntries(Object.entries(patch).filter(([, v]) => v)));
  },
  setProfile(source, profile, expected) {
    const s = this.get(source);
    if (!s || Object.entries(expected || {}).some(([k, v]) => s.cookie[k] !== v)) return false;
    s.profile = profile;
    return true;
  },
  clear(source, options = {}) {
    if (options.expired && this.get(source)) expired.add(source);
    else expired.delete(source);
    delete store.sessions[source];
  },
  takeExpired: (source) => expired.delete(source)
};

// ../cocomusic/src/server/music/netease/client.ts
var import_node_crypto4 = require("node:crypto");

// ../cocomusic/src/server/music/errors.ts
var CatalogError = class extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
  status;
};
var PlaybackUnavailableError = class extends CatalogError {
};
var DownloadUnavailableError = class extends CatalogError {
};

// ../cocomusic/src/server/music/netease/check-token.ts
var import_node_crypto2 = require("node:crypto");
var SALT = "dAWsBhCqtOaNLLJ25hBzWbqWXwiK99Wd";
var KEY = Buffer.from([31, 125, 244, 60, 32, 48]);
var K = 4294967296;
var u32be = (n) => Buffer.from([n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255]);
function makeE(now) {
  const clock = Buffer.concat([u32be(Math.floor(now / K) >>> 0), u32be(now % K >>> 0)]);
  const rand = (0, import_node_crypto2.randomBytes)(8);
  const out = Buffer.alloc(16);
  for (let l = 0; l < 16; l++) {
    const g = l >> 1;
    const r = rand[g];
    const c = clock[g];
    out[l] = (l & 1) === 0 ? (r & 16) >>> 4 | (r & 32) >>> 3 | (r & 64) >>> 2 | (r & 128) >>> 1 | (c & 16) >>> 3 | (c & 32) >>> 2 | (c & 64) >>> 1 | c & 128 : r & 1 | (r & 2) << 1 | (r & 4) << 2 | (r & 8) << 3 | (c & 1) << 1 | (c & 2) << 2 | (c & 4) << 3 | (c & 8) << 4;
  }
  return out;
}
function b(now = Date.now()) {
  const e = makeE(now);
  const md53 = (0, import_node_crypto2.createHash)("md5").update(e.toString("hex") + SALT, "utf8").digest("hex");
  return Buffer.concat([Buffer.from(md53.slice(0, 16), "hex"), e]).toString("base64").replace(/=+$/, "");
}
function la(input) {
  const bytes = [];
  for (let i = 0; i < input.length; i++) {
    if (input[i] === "%" && i + 2 < input.length) {
      bytes.push(parseInt(input.slice(i + 1, i + 3), 16) & 255);
      i += 2;
    } else bytes.push(input.charCodeAt(i) & 255);
  }
  return Buffer.from(bytes.map((value, index) => 256 - ((value ^ KEY[index % KEY.length]) & 255) & 255)).toString("hex");
}
function eapiCheckToken() {
  return la(JSON.stringify({ r: 1, d: "jiEABHxUxtVBFBVEQFKSgnoWYHsMEqAV", b: b() }));
}

// ../cocomusic/src/server/music/netease/crypto.ts
var import_node_crypto3 = require("node:crypto");
var IV = Buffer.from("0102030405060708");
var PRESET_KEY = "0CoJUm6Qyw8W8jud";
var EAPI_KEY = Buffer.from("e82ckenh8dichen8");
var BASE62 = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
var RSA_MODULUS = BigInt(
  "0xe0b509f6259df8642dbc35662901477df22677ec152b5ff68ace615bb7b725152b3ab17a876aea8a5aa76d2e417629ec4ee341f56135fccf695280104e0312ecbda92557c93870114af6c9d05c4f7f0c3685b7a46bee255932575cce10b424d813cfe4875d3e82047b97ddef52741d546b8e289dc6935b3ece0462db0a22b8e7"
);
function aesCbcBase64(text4, key) {
  const cipher = (0, import_node_crypto3.createCipheriv)("aes-128-cbc", Buffer.from(key), IV);
  return Buffer.concat([cipher.update(text4, "utf8"), cipher.final()]).toString("base64");
}
function modPow(base, exponent, modulus) {
  let result = 1n;
  let b2 = base % modulus;
  let e = exponent;
  while (e > 0n) {
    if (e & 1n) result = result * b2 % modulus;
    b2 = b2 * b2 % modulus;
    e >>= 1n;
  }
  return result;
}
function rsaNoPadding(secret) {
  const reversed = Buffer.from([...secret].reverse().join(""));
  return modPow(BigInt(`0x${reversed.toString("hex")}`), 65537n, RSA_MODULUS).toString(16).padStart(256, "0");
}
function weapi(payload) {
  const text4 = JSON.stringify(payload);
  let secret = "";
  for (const byte of (0, import_node_crypto3.randomBytes)(16)) secret += BASE62[byte % 62];
  return {
    params: aesCbcBase64(aesCbcBase64(text4, PRESET_KEY), secret),
    encSecKey: rsaNoPadding(secret)
  };
}
function eapi(uri, payload) {
  const text4 = JSON.stringify(payload);
  const digest = (0, import_node_crypto3.createHash)("md5").update(`nobody${uri}use${text4}md5forencrypt`).digest("hex");
  const cipher = (0, import_node_crypto3.createCipheriv)("aes-128-ecb", EAPI_KEY, null);
  const data = `${uri}-36cd479b6b5-${text4}-36cd479b6b5-${digest}`;
  return { params: Buffer.concat([cipher.update(data, "utf8"), cipher.final()]).toString("hex").toUpperCase() };
}
function eapiDecrypt(buffer) {
  const decipher = (0, import_node_crypto3.createDecipheriv)("aes-128-ecb", EAPI_KEY, null);
  return Buffer.concat([decipher.update(buffer), decipher.final()]).toString("utf8");
}

// ../cocomusic/src/server/music/netease/client.ts
var BASE = "https://music.163.com";
var EAPI_BASE = "https://interface.music.163.com";
var WEB_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
var DESKTOP_UA = "Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/91.0.4472.164 NeteaseMusicDesktop/3.1.19.204510";
var TIMEOUT_MS = 12e3;
var NeteaseError = class extends CatalogError {
  constructor(message, status = 502, code) {
    super(message, status);
    this.code = code;
  }
  code;
};
var visitor = [`NMTID=${(0, import_node_crypto4.randomBytes)(16).toString("hex")}`, `_ntes_nuid=${(0, import_node_crypto4.randomBytes)(16).toString("hex")}`];
var musicU = (options) => options.auth === false ? "" : session.get("netease")?.cookie.MUSIC_U ?? "";
function parseSetCookie(response) {
  const pairs = {};
  for (const line of response.headers.getSetCookie?.() ?? []) {
    const [pair] = line.split(";");
    const index = pair.indexOf("=");
    if (index > 0) pairs[pair.slice(0, index).trim()] = pair.slice(index + 1).trim();
  }
  return pairs;
}
async function send(url, form, headers) {
  try {
    return await fetch(url, {
      method: "POST",
      body: new URLSearchParams(form),
      headers: { "Content-Type": "application/x-www-form-urlencoded", ...headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store"
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    throw new NeteaseError(timedOut ? "\u7F51\u6613\u4E91\u97F3\u4E50\u8BF7\u6C42\u8D85\u65F6\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5" : "\u65E0\u6CD5\u8FDE\u63A5\u7F51\u6613\u4E91\u97F3\u4E50\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC", 504);
  }
}
function check(body, options) {
  if (!body) throw new NeteaseError("\u7F51\u6613\u4E91\u97F3\u4E50\u8FD4\u56DE\u4E86\u65E0\u6CD5\u89E3\u6790\u7684\u6570\u636E");
  const code = Number(body.code);
  if (code === 200 || options.okCodes?.includes(code)) return body;
  if (code === 301) throw new NeteaseError("\u8BF7\u5148\u767B\u5F55\u7F51\u6613\u4E91\u97F3\u4E50\u8D26\u53F7", 401, code);
  throw new NeteaseError(String(body.message || body.msg || `\u7F51\u6613\u4E91\u97F3\u4E50\u63A5\u53E3\u9519\u8BEF\uFF08${body.code}\uFF09`), 502, code);
}
async function neteaseRequest(path2, data = {}, options = {}) {
  const mode = options.crypto ?? "weapi";
  const form = mode === "weapi" ? weapi({ ...data, csrf_token: "" }) : Object.fromEntries(Object.entries(data).map(([key, value]) => [key, String(value)]));
  const token = musicU(options);
  const cookie = ["__remember_me=true", `os=${options.os ?? "pc"}`, "appver=3.1.19.204510", ...visitor, ...token ? [`MUSIC_U=${token}`] : []].join("; ");
  const response = await send(`${BASE}/${mode}${path2}`, form, { "User-Agent": WEB_UA, Referer: `${BASE}/`, Origin: BASE, Cookie: cookie });
  if (!response.ok) throw new NeteaseError(`\u7F51\u6613\u4E91\u97F3\u4E50\u8FD4\u56DE\u5F02\u5E38\u72B6\u6001\uFF08${response.status}\uFF09`);
  options.onCookies?.(parseSetCookie(response));
  return check(await response.json().catch(() => null), options);
}
async function neteaseEapi(uri, data = {}, options = {}) {
  const token = musicU(options);
  const header = {
    os: "pc",
    appver: "3.1.19.204510",
    osver: "Microsoft-Windows-11-Home-China-build-22631-64bit",
    requestId: "0",
    deviceId: session.deviceId(),
    ...token ? { MUSIC_U: token } : {}
  };
  const headers = {
    "User-Agent": DESKTOP_UA,
    Cookie: Object.entries(header).map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join("; ")
  };
  const payload = { ...data, header: { ...header } };
  if (options.checkToken) {
    const checkToken = eapiCheckToken();
    headers["x-anticheattoken"] = checkToken;
    payload.header["X-anticheattoken"] = checkToken;
  }
  const response = await send(`${EAPI_BASE}/eapi${uri.slice(4)}`, eapi(uri, { ...payload, e_r: true }), headers);
  if (!response.ok) throw new NeteaseError(`\u7F51\u6613\u4E91\u97F3\u4E50\u8FD4\u56DE\u5F02\u5E38\u72B6\u6001\uFF08${response.status}\uFF09`);
  options.onCookies?.(parseSetCookie(response));
  const buffer = Buffer.from(await response.arrayBuffer());
  let body = null;
  try {
    body = JSON.parse(buffer.toString("utf8"));
  } catch {
    try {
      body = JSON.parse(eapiDecrypt(buffer));
    } catch {
      body = null;
    }
  }
  return check(body, options);
}

// ../cocomusic/src/server/music/netease/mappers.ts
var record = (value) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
var rows = (value) => Array.isArray(value) ? value.map(record) : [];
var text = (value) => typeof value === "string" || typeof value === "number" ? String(value) : "";
var num = (value) => value !== null && value !== "" && Number.isFinite(Number(value)) ? Number(value) : void 0;
var SOURCE = "netease";
function image(value, size = 400) {
  const url = text(value).replace(/^http:/, "https:");
  if (!url.startsWith("https://")) return void 0;
  return `${url.split("?")[0]}?param=${size}y${size}`;
}
function mapTrack(song, coverSize = 200) {
  const album = record(song.al ?? song.album);
  const artists = rows(song.ar ?? song.artists).map((artist) => ({ id: text(artist.id), name: text(artist.name) })).filter((artist) => artist.name);
  const ms = num(song.dt ?? song.duration);
  return {
    id: text(song.id),
    source: SOURCE,
    title: text(song.name) || "\u672A\u77E5\u6B4C\u66F2",
    artist: artists.map((artist) => artist.name).join(" / ") || "\u672A\u77E5\u6B4C\u624B",
    artists,
    album: text(album.name) || void 0,
    albumId: text(album.id) || void 0,
    cover: image(album.picUrl, coverSize),
    duration: ms ? Math.round(ms / 1e3) : void 0,
    // fee 1 = VIP-only, 4 = paid album (NetEase convention).
    vip: song.fee === 1 || song.fee === 4
  };
}
function mapPlaylist(item, tag) {
  const tags = Array.isArray(item.tags) ? item.tags.map(text).filter(Boolean) : [];
  return {
    id: text(item.id),
    source: SOURCE,
    name: text(item.name),
    cover: image(item.picUrl ?? item.coverImgUrl),
    trackCount: num(item.trackCount),
    playCount: num(item.playCount),
    creator: text(record(item.creator).nickname) || void 0,
    tag: tag || text(item.copywriter) || tags[0] || void 0
  };
}
function mapAlbum(album) {
  const artists = rows(album.artists).map((artist) => text(artist.name)).filter(Boolean);
  return {
    id: text(album.id),
    source: SOURCE,
    name: text(album.name),
    artist: artists.join(" / ") || text(record(album.artist).name) || "\u672A\u77E5\u6B4C\u624B",
    cover: image(album.picUrl),
    trackCount: num(album.size),
    publishTime: num(album.publishTime)
  };
}
function mapArtist(artist) {
  const alias = Array.isArray(artist.alias) ? artist.alias.map(text).filter(Boolean) : [];
  return {
    id: text(artist.id),
    source: SOURCE,
    name: text(artist.name),
    avatar: image(artist.img1v1Url ?? artist.picUrl, 300),
    alias: alias[0],
    songCount: num(artist.musicSize),
    albumCount: num(artist.albumSize)
  };
}

// ../cocomusic/src/server/music/netease/regions.ts
var PROVINCES = {
  11: "\u5317\u4EAC",
  12: "\u5929\u6D25",
  13: "\u6CB3\u5317",
  14: "\u5C71\u897F",
  15: "\u5185\u8499\u53E4",
  21: "\u8FBD\u5B81",
  22: "\u5409\u6797",
  23: "\u9ED1\u9F99\u6C5F",
  31: "\u4E0A\u6D77",
  32: "\u6C5F\u82CF",
  33: "\u6D59\u6C5F",
  34: "\u5B89\u5FBD",
  35: "\u798F\u5EFA",
  36: "\u6C5F\u897F",
  37: "\u5C71\u4E1C",
  41: "\u6CB3\u5357",
  42: "\u6E56\u5317",
  43: "\u6E56\u5357",
  44: "\u5E7F\u4E1C",
  45: "\u5E7F\u897F",
  46: "\u6D77\u5357",
  50: "\u91CD\u5E86",
  51: "\u56DB\u5DDD",
  52: "\u8D35\u5DDE",
  53: "\u4E91\u5357",
  54: "\u897F\u85CF",
  61: "\u9655\u897F",
  62: "\u7518\u8083",
  63: "\u9752\u6D77",
  64: "\u5B81\u590F",
  65: "\u65B0\u7586",
  71: "\u53F0\u6E7E",
  81: "\u9999\u6E2F",
  82: "\u6FB3\u95E8"
};
var CITIES = {
  1301: "\u77F3\u5BB6\u5E84",
  1401: "\u592A\u539F",
  2101: "\u6C88\u9633",
  2102: "\u5927\u8FDE",
  2201: "\u957F\u6625",
  2301: "\u54C8\u5C14\u6EE8",
  3201: "\u5357\u4EAC",
  3202: "\u65E0\u9521",
  3205: "\u82CF\u5DDE",
  3301: "\u676D\u5DDE",
  3302: "\u5B81\u6CE2",
  3401: "\u5408\u80A5",
  3501: "\u798F\u5DDE",
  3502: "\u53A6\u95E8",
  3601: "\u5357\u660C",
  3607: "\u8D63\u5DDE",
  3701: "\u6D4E\u5357",
  3702: "\u9752\u5C9B",
  4101: "\u90D1\u5DDE",
  4201: "\u6B66\u6C49",
  4301: "\u957F\u6C99",
  4401: "\u5E7F\u5DDE",
  4403: "\u6DF1\u5733",
  4404: "\u73E0\u6D77",
  4406: "\u4F5B\u5C71",
  4419: "\u4E1C\u839E",
  4501: "\u5357\u5B81",
  4601: "\u6D77\u53E3",
  5101: "\u6210\u90FD",
  5201: "\u8D35\u9633",
  5301: "\u6606\u660E",
  6101: "\u897F\u5B89",
  6201: "\u5170\u5DDE"
};
var SINGLE = /* @__PURE__ */ new Set([11, 12, 31, 50, 81, 82]);
function regionName(province, city) {
  if (!province || province <= 0) return void 0;
  const provinceKey = Math.floor(province / 1e4);
  const name = PROVINCES[provinceKey];
  if (!name) return void 0;
  if (SINGLE.has(provinceKey) || !city) return name;
  const cityName = CITIES[Math.floor(city / 100)];
  return cityName ? `${name} ${cityName}` : name;
}

// ../cocomusic/src/server/music/netease/user-detail.ts
var ZODIAC = [
  [120, "\u6469\u7FAF\u5EA7"],
  [219, "\u6C34\u74F6\u5EA7"],
  [321, "\u53CC\u9C7C\u5EA7"],
  [420, "\u767D\u7F8A\u5EA7"],
  [521, "\u91D1\u725B\u5EA7"],
  [622, "\u53CC\u5B50\u5EA7"],
  [723, "\u5DE8\u87F9\u5EA7"],
  [823, "\u72EE\u5B50\u5EA7"],
  [923, "\u5904\u5973\u5EA7"],
  [1024, "\u5929\u79E4\u5EA7"],
  [1123, "\u5929\u874E\u5EA7"],
  [1222, "\u5C04\u624B\u5EA7"],
  [1232, "\u6469\u7FAF\u5EA7"]
];
function fromBirthday(ms) {
  if (!ms || ms < 0) return {};
  const date = new Date(ms);
  const year = date.getFullYear();
  if (year < 1920 || year > (/* @__PURE__ */ new Date()).getFullYear()) return {};
  const key = (date.getMonth() + 1) * 100 + date.getDate();
  const zodiac = ZODIAC.find(([limit]) => key < limit)?.[1];
  return { ageGroup: `${String(Math.floor(year / 10) * 10).slice(2)}\u540E`, zodiac };
}
var AUTH_LABELS = { 2: "\u7F51\u6613\u97F3\u4E50\u4EBA", 4: "\u7F51\u6613\u97F3\u4E50\u4EBA", 10: "\u5B98\u65B9\u8BA4\u8BC1", 200: "\u8FBE\u4EBA" };
async function userDetail(base) {
  const [detail, counts] = await Promise.allSettled([
    neteaseRequest(`/v1/user/detail/${base.id}`),
    neteaseRequest("/subcount")
  ]);
  const data = detail.status === "fulfilled" ? detail.value : {};
  const profile = record(data.profile);
  const sub = counts.status === "fulfilled" ? counts.value : {};
  const gender = num(profile.gender);
  const authType = num(record(record(profile.mainAuthType)).type ?? profile.authority);
  const createdAt = num(data.createTime ?? profile.createTime);
  return {
    ...base,
    nickname: text(profile.nickname) || base.nickname,
    avatar: image(profile.avatarUrl, 200) ?? base.avatar,
    vipType: num(profile.vipType) ?? base.vipType,
    background: image(profile.backgroundUrl, 800),
    signature: text(profile.signature).trim() || void 0,
    level: num(data.level),
    listenSongs: num(data.listenSongs),
    accountDays: num(data.createDays),
    createdAt,
    gender: gender === 1 ? "male" : gender === 2 ? "female" : void 0,
    ...fromBirthday(num(profile.birthday)),
    region: regionName(num(profile.province), num(profile.city)),
    follows: num(profile.follows),
    followers: num(profile.followeds),
    events: num(profile.eventCount),
    playlists: num(profile.playlistCount) ?? num(sub.createdPlaylistCount),
    collections: counts.status === "fulfilled" ? { playlists: num(sub.subPlaylistCount), albums: num(sub.albumCount ?? sub.subAlbumCount), artists: num(sub.artistCount), mvs: num(sub.mvCount) } : void 0,
    verified: authType && AUTH_LABELS[authType] ? AUTH_LABELS[authType] : void 0,
    url: `https://music.163.com/#/user/home?id=${base.id}`
  };
}

// ../cocomusic/src/server/music/netease/account.ts
function mapProfile(profile, account = {}) {
  return {
    id: text(profile.userId ?? account.id),
    source: SOURCE,
    nickname: text(profile.nickname) || "\u7F51\u6613\u4E91\u7528\u6237",
    avatar: image(profile.avatarUrl, 120),
    vipType: num(account.vipType ?? profile.vipType) ?? 0
  };
}
function requireUser() {
  const current2 = session.get("netease");
  if (!current2?.cookie.MUSIC_U || !current2.profile) throw new NeteaseError("\u8BF7\u5148\u767B\u5F55\u7F51\u6613\u4E91\u97F3\u4E50\u8D26\u53F7", 401);
  return current2.profile;
}
async function fetchProfile() {
  const data = await neteaseRequest("/nuser/account/get");
  const profile = record(data.profile);
  if (!text(profile.userId)) return null;
  return mapProfile(profile, record(data.account));
}
var neteaseAccount = {
  async qrCreate() {
    const data = await neteaseEapi("/api/login/qrcode/unikey", { type: 3 }, { auth: false });
    const key = text(data.unikey);
    if (!key) throw new NeteaseError("\u65E0\u6CD5\u83B7\u53D6\u767B\u5F55\u4E8C\u7EF4\u7801\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
    return { key, url: `https://music.163.com/login?codekey=${encodeURIComponent(key)}` };
  },
  async qrCheck(key) {
    let cookies = {};
    const data = await neteaseEapi("/api/login/qrcode/client/login", { key, type: 3 }, { auth: false, okCodes: [800, 801, 802, 803], onCookies: (value) => {
      cookies = value;
    } });
    const code = Number(data.code);
    if (code === 800) return { status: "expired" };
    if (code === 801) return { status: "waiting" };
    if (code === 802) return { status: "scanned", nickname: text(data.nickname) || void 0, avatar: image(data.avatarUrl, 120) };
    if (!cookies.MUSIC_U) throw new NeteaseError("\u767B\u5F55\u672A\u8FD4\u56DE\u51ED\u636E\uFF0C\u8BF7\u91CD\u65B0\u626B\u7801");
    session.set("netease", cookies);
    const profile = await fetchProfile();
    if (!profile) {
      session.clear("netease");
      throw new NeteaseError("\u767B\u5F55\u72B6\u6001\u6821\u9A8C\u5931\u8D25\uFF0C\u8BF7\u91CD\u65B0\u626B\u7801");
    }
    session.setProfile("netease", profile);
    return { status: "success", profile };
  },
  async profile(verifiedOnly = false) {
    const current2 = session.get("netease");
    if (!current2?.cookie.MUSIC_U) return null;
    try {
      const profile = await fetchProfile();
      if (session.get("netease")?.cookie.MUSIC_U !== current2.cookie.MUSIC_U) return null;
      if (!profile) {
        session.clear("netease", { expired: true });
        return null;
      }
      return session.setProfile("netease", profile, current2.cookie) ? profile : null;
    } catch (error) {
      if (session.get("netease")?.cookie.MUSIC_U !== current2.cookie.MUSIC_U) return null;
      if (error instanceof NeteaseError && error.status === 504) return verifiedOnly ? null : current2.profile ?? null;
      if (error instanceof NeteaseError && error.status === 401) {
        session.clear("netease", { expired: true });
        return null;
      }
      throw error;
    }
  },
  async detail() {
    return userDetail(requireUser());
  },
  async logout() {
    await neteaseRequest("/logout").catch(() => void 0);
    session.clear("netease");
  },
  async likedIds() {
    const user = requireUser();
    const data = await neteaseEapi("/api/song/like/get", { uid: user.id });
    return (Array.isArray(data.ids) ? data.ids : []).map(text).filter(Boolean);
  },
  async likeSong(id, like) {
    const user = requireUser();
    await neteaseEapi("/api/song/like", { trackId: id, userid: user.id, like });
  },
  async userPlaylists() {
    const user = requireUser();
    const data = await neteaseEapi("/api/user/playlist", { uid: user.id, limit: "1000", offset: "0" });
    const list = rows(data.playlist);
    const likedIndex = Math.max(0, list.findIndex((item) => Number(item.specialType) === 5));
    return list.map((item, index) => {
      const creator = text(record(item.creator).userId ?? item.userId);
      const own = creator === user.id;
      return {
        ...mapPlaylist(item),
        own,
        liked: own && index === likedIndex,
        privacy: Number(item.privacy) === 10 ? "private" : "public"
      };
    });
  },
  async subscribePlaylist(id, subscribe) {
    requireUser();
    await neteaseEapi(`/api/playlist/${subscribe ? "subscribe" : "unsubscribe"}`, { id });
  },
  async createPlaylist(name, privacy) {
    requireUser();
    const data = await neteaseEapi("/api/playlist/create", { name, privacy: privacy === "private" ? "10" : "0", type: "NORMAL" }, { checkToken: true });
    const playlist = record(data.playlist);
    if (!text(playlist.id)) throw new NeteaseError("\u521B\u5EFA\u6B4C\u5355\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
    return { ...mapPlaylist(playlist), own: true, privacy };
  },
  async deletePlaylist(id) {
    requireUser();
    await neteaseRequest("/playlist/remove", { ids: `[${id}]` });
  },
  async renamePlaylist(id, name) {
    requireUser();
    await neteaseEapi("/api/playlist/update/name", { id, name });
  },
  async editPlaylistTracks(playlistId, trackIds, op) {
    requireUser();
    const body = { op, pid: playlistId, trackIds: JSON.stringify(trackIds), imme: "true" };
    try {
      await neteaseEapi("/api/playlist/manipulate/tracks", body);
    } catch (error) {
      if (!(error instanceof NeteaseError) || error.code !== 512) throw error;
      await neteaseEapi("/api/playlist/manipulate/tracks", { ...body, trackIds: JSON.stringify([...trackIds, ...trackIds]) });
    }
  }
};

// ../cocomusic/src/server/music/artist-biography.ts
function artistText(value) {
  return typeof value === "string" ? value.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\r\n?/g, "\n").trim() : "";
}
function mapBiography(brief, sections) {
  const items = Array.isArray(sections) ? sections : [];
  return {
    brief: artistText(brief),
    sections: items.flatMap((value) => {
      if (!value || typeof value !== "object") return [];
      const item = value;
      const text4 = artistText(item.txt ?? item.content);
      return text4 ? [{ title: artistText(item.ti ?? item.title) || "\u66F4\u591A\u4ECB\u7ECD", text: text4 }] : [];
    })
  };
}

// ../cocomusic/src/server/music/netease/artists.ts
async function artistBiography(id) {
  const data = await neteaseRequest("/artist/introduction", { id });
  return mapBiography(data.briefDesc, data.introduction);
}
async function artistInfo(id) {
  const data = await neteaseEapi("/api/artist/head/info/get", { id });
  const artist = record(record(data.data).artist);
  if (!text(artist.id)) throw new NeteaseError("\u6B4C\u624B\u4E0D\u5B58\u5728", 404);
  const alias = [...Array.isArray(artist.alias) ? artist.alias : [], ...Array.isArray(artist.transNames) ? artist.transNames : []].map(text).filter(Boolean);
  return {
    id: text(artist.id),
    source: SOURCE,
    name: text(artist.name),
    avatar: image(artist.avatar ?? artist.cover, 400),
    cover: image(artist.cover ?? artist.avatar, 1200),
    alias: [...new Set(alias)],
    identity: text(record(record(data.data).identify).imageDesc) || (Array.isArray(artist.identities) ? artist.identities.map(text).join("\u3001") : "") || void 0,
    description: text(artist.briefDesc) || void 0,
    songCount: num(artist.musicSize),
    albumCount: num(artist.albumSize)
  };
}
async function artistSongs(id, offset, limit) {
  const data = await neteaseEapi("/api/v1/artist/songs", { id, private_cloud: "true", work_type: 1, order: "hot", offset, limit });
  const items = rows(data.songs).map((song) => mapTrack(song));
  const total = num(data.total) ?? offset + items.length;
  return { items, total, hasMore: data.more === true && items.length > 0 };
}
async function artistAlbums(id, offset, limit) {
  const data = await neteaseRequest(`/artist/albums/${encodeURIComponent(id)}`, { limit, offset, total: true });
  const items = rows(data.hotAlbums).map(mapAlbum);
  const total = num(record(data.artist).albumSize) ?? offset + items.length;
  return { items, total, hasMore: data.more === true };
}

// ../cocomusic/src/server/music/netease/collections.ts
async function playlistDetail(id, offset, limit) {
  const data = await neteaseRequest("/v6/playlist/detail", { id, n: 1e5, s: 0 }, { crypto: "api" });
  const playlist = record(data.playlist);
  if (!text(playlist.id)) throw new NeteaseError("\u6B4C\u5355\u4E0D\u5B58\u5728\u6216\u672A\u516C\u5F00", 404);
  const ids = rows(playlist.trackIds).map((item) => text(item.id)).filter(Boolean);
  const pageIds = ids.slice(offset, offset + limit);
  const songs = pageIds.length ? rows((await neteaseRequest("/v3/song/detail", { c: JSON.stringify(pageIds.map((songId) => ({ id: Number(songId) }))) })).songs) : rows(playlist.tracks).slice(offset, offset + limit);
  const byId = new Map(songs.map((song) => [text(song.id), song]));
  const ordered = pageIds.length ? pageIds.map((songId) => byId.get(songId)).filter((song) => Boolean(song)) : songs;
  const creator = record(playlist.creator);
  const total = num(playlist.trackCount) ?? ids.length;
  return {
    info: {
      kind: "playlist",
      id: text(playlist.id),
      source: SOURCE,
      name: text(playlist.name),
      cover: image(playlist.coverImgUrl, 600),
      description: text(playlist.description) || void 0,
      owner: text(creator.nickname) ? { name: text(creator.nickname), avatar: image(creator.avatarUrl, 80) } : void 0,
      tags: Array.isArray(playlist.tags) ? playlist.tags.map(text).filter(Boolean) : [],
      trackCount: total,
      playCount: num(playlist.playCount),
      subscribedCount: num(playlist.subscribedCount),
      createdAt: num(playlist.createTime),
      updatedAt: num(playlist.updateTime)
    },
    tracks: ordered.map((song) => mapTrack(song)),
    offset,
    hasMore: offset + ordered.length < Math.min(total, ids.length || total)
  };
}
async function albumDetail(id) {
  const data = await neteaseRequest(`/v1/album/${encodeURIComponent(id)}`);
  const album = record(data.album);
  if (!text(album.id)) throw new NeteaseError("\u4E13\u8F91\u4E0D\u5B58\u5728\u6216\u5DF2\u4E0B\u67B6", 404);
  const artist = record(album.artist);
  const songs = rows(data.songs);
  return {
    info: {
      kind: "album",
      id: text(album.id),
      source: SOURCE,
      name: text(album.name),
      cover: image(album.picUrl, 600),
      description: text(album.description) || void 0,
      owner: text(artist.name) ? { name: rows(album.artists).map((item) => text(item.name)).filter(Boolean).join(" / ") || text(artist.name), avatar: image(artist.img1v1Url ?? artist.picUrl, 80) } : void 0,
      tags: [text(album.subType), text(album.type)].filter(Boolean),
      trackCount: num(album.size) ?? songs.length,
      createdAt: num(album.publishTime),
      company: text(album.company) || void 0
    },
    // Album song bodies omit `al.picUrl`; fill from the album.
    tracks: songs.map((song) => ({ ...mapTrack(song), cover: image(album.picUrl, 200) })),
    offset: 0,
    hasMore: false
  };
}

// ../cocomusic/src/server/music/sample-unique.ts
function sampleUnique(primary, pool, count) {
  const seen = /* @__PURE__ */ new Set();
  const picked = [];
  for (const item of primary) {
    if (!item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    picked.push(item);
    if (picked.length >= count) return picked;
  }
  const rest = pool.filter((item) => item.id && !seen.has(item.id));
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  for (const item of rest) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    picked.push(item);
    if (picked.length >= count) break;
  }
  return picked;
}

// ../cocomusic/src/server/music/ids.ts
var PATTERNS = {
  netease: { song: /^\d{1,20}$/, playlist: /^\d{1,20}$/, album: /^\d{1,20}$/, artist: /^\d{1,20}$/ },
  qq: {
    song: /^[0-9A-Za-z]{6,24}(\.\d{1,20})?$/,
    playlist: /^\d{1,20}$/,
    album: /^[0-9A-Za-z]{6,24}$/,
    artist: /^[0-9A-Za-z]{6,24}$/
  },
  kugou: {
    song: /^[0-9A-Fa-f]{32}(\.\d{0,20}){0,2}$/,
    playlist: /^(\d{1,20}|collection_[0-9_]{3,60}|gcid_[0-9a-z]{4,40})$/,
    album: /^\d{1,20}$/,
    artist: /^\d{1,20}$/
  }
};
function validId(source, kind, id) {
  return PATTERNS[source === "kugou-lite" ? "kugou" : source]?.[kind].test(id) ?? false;
}
var SOURCE_NAMES = { netease: "\u7F51\u6613\u4E91\u97F3\u4E50", qq: "QQ \u97F3\u4E50", kugou: "\u9177\u72D7\u97F3\u4E50", "kugou-lite": "\u9177\u72D7\u6982\u5FF5\u7248" };

// ../cocomusic/src/server/music/netease/discovery.ts
async function playlistTop(id, count) {
  const data = await neteaseRequest("/v6/playlist/detail", { id, n: count, s: 0 }, { crypto: "api" });
  return rows(record(data.playlist).tracks).slice(0, count).map((song) => mapTrack(song));
}
async function charts(limit) {
  const data = await neteaseRequest("/toplist/detail");
  const lists = rows(data.list).slice(0, limit);
  const result = await Promise.all(lists.map(async (list) => {
    const id = text(list.id);
    const tracks = await playlistTop(id, 3).catch(() => []);
    const fallback = rows(list.tracks).map((item, index) => ({
      id: `${id}-${index}`,
      source: SOURCE,
      title: text(item.first),
      artist: text(item.second)
    }));
    const entries = (tracks.length ? tracks : fallback).slice(0, 3).map((track2, index) => ({ rank: index + 1, track: track2 }));
    return { id, source: SOURCE, name: text(list.name), updateLabel: text(list.updateFrequency) || void 0, cover: image(list.coverImgUrl), entries };
  }));
  return result.filter((chart) => chart.entries.length);
}
async function dailySongs() {
  if (!session.get("netease")?.cookie.MUSIC_U) throw new NeteaseError("\u8BF7\u5148\u767B\u5F55\u7F51\u6613\u4E91\u97F3\u4E50\u8D26\u53F7", 401);
  const response = await neteaseRequest("/v3/discovery/recommend/songs", {}, { os: "ios" });
  const songs = record(response.data).dailySongs;
  if (!Array.isArray(songs)) throw new NeteaseError("\u7F51\u6613\u4E91\u672A\u8FD4\u56DE\u6BCF\u65E5\u63A8\u8350\u6B4C\u66F2\u5217\u8868");
  return { tracks: rows(songs).filter((song) => text(song.id)).map((song) => mapTrack(song)) };
}
async function recommendedPlaylists(loggedIn) {
  if (loggedIn) {
    const data2 = await neteaseRequest("/v1/discovery/recommend/resource");
    if (!Array.isArray(data2.recommend)) throw new NeteaseError("\u7F51\u6613\u4E91\u672A\u8FD4\u56DE\u6BCF\u65E5\u63A8\u8350\u6B4C\u5355");
    return rows(data2.recommend).filter((item) => text(item.id)).map((item) => mapPlaylist({ ...item, playCount: item.playcount ?? item.playCount }, "\u6BCF\u65E5\u63A8\u8350"));
  }
  const data = await neteaseRequest("/personalized/playlist", { limit: 36, total: true, n: 1e3 }, { auth: false });
  return sampleUnique([], rows(data.result).map((item) => mapPlaylist(item)), 12);
}
async function publicSongs() {
  const data = await neteaseRequest("/personalized/newsong", { type: "recommend", limit: 9, areaId: 0 }, { auth: false });
  return rows(data.result).map((item) => {
    const track2 = mapTrack(record(item.song));
    return { ...track2, cover: track2.cover ?? image(item.picUrl, 200) };
  });
}
async function personalFm() {
  if (!session.get("netease")?.cookie.MUSIC_U) throw new NeteaseError("\u8BF7\u5148\u767B\u5F55\u7F51\u6613\u4E91\u97F3\u4E50\u8D26\u53F7", 401);
  const response = await neteaseRequest("/v1/radio/get", {});
  return rows(response.data).map((song) => mapTrack(song)).filter((track2) => validId(SOURCE, "song", track2.id));
}
async function discoveryCards() {
  const response = await neteaseRequest("/homepage/block/page", { refresh: false }, { os: "ios" });
  const blocks = rows(record(response.data).blocks);
  const cards = [];
  const seen = /* @__PURE__ */ new Set();
  for (const [code, label, limit] of [
    ["HOMEPAGE_BLOCK_MGC_PLAYLIST", "\u96F7\u8FBE\u6B4C\u5355", 2],
    ["HOMEPAGE_BLOCK_OFFICIAL_PLAYLIST", "\u4E13\u5C5E\u573A\u666F\u6B4C\u5355", 1]
  ]) {
    const block = blocks.find((item) => item.blockCode === code);
    const resources = rows(block?.creatives).flatMap((creative) => rows(creative.resources));
    let added = 0;
    for (const resource of resources) {
      const id = text(resource.resourceId);
      const ui = record(resource.uiElement);
      const name = text(record(ui.mainTitle).title);
      if (resource.resourceType !== "list" || !name || !validId(SOURCE, "playlist", id) || seen.has(id)) continue;
      cards.push({ kind: "playlist", id, title: name, subtitle: label, cover: image(record(ui.image).imageUrl) });
      seen.add(id);
      if (++added === limit) break;
    }
  }
  return cards;
}
async function featured() {
  const loggedIn = Boolean(session.get("netease")?.cookie.MUSIC_U);
  const [playlists4, tracks, chartList, fm, discovery] = await Promise.all([
    recommendedPlaylists(loggedIn),
    loggedIn ? dailySongs().then((result) => result.tracks) : publicSongs(),
    charts(2),
    loggedIn ? personalFm().catch(() => []) : [],
    loggedIn ? discoveryCards().catch(() => []) : []
  ]);
  const recommendationCards = [];
  if (loggedIn) {
    if (fm.length) recommendationCards.push({ kind: "radio", title: "\u79C1\u4EBA FM", tracks: fm });
    recommendationCards.push({ kind: "daily", title: "\u6BCF\u65E5\u63A8\u8350\u6B4C\u66F2", cover: tracks[0]?.cover, subtitle: `\u4ECA\u65E5\u63A8\u8350 \xB7 ${tracks.length} \u9996` }, ...discovery);
  }
  return { playlists: playlists4, tracks, charts: chartList, dailySongs: loggedIn, dailyPlaylists: loggedIn, recommendationCards };
}
async function newReleases() {
  const [songs, albums] = await Promise.all([
    neteaseRequest("/v1/discovery/new/songs", { areaId: 0, total: true }),
    neteaseRequest("/album/new", { area: "ALL", limit: 12, offset: 0, total: true })
  ]);
  return {
    tracks: rows(songs.data).slice(0, 9).map((song) => mapTrack(song)),
    albums: rows(albums.albums).map(mapAlbum)
  };
}
async function topArtists(limit) {
  const data = await neteaseRequest("/artist/top", { limit, offset: 0, total: true });
  return rows(data.artists).map(mapArtist);
}
async function categories() {
  const data = await neteaseRequest("/playlist/catalogue");
  const labels = record(data.categories);
  const groups = /* @__PURE__ */ new Map();
  for (const [key, label] of Object.entries(labels)) groups.set(key, { id: key, label: text(label), options: [] });
  for (const sub of rows(data.sub)) {
    const group = groups.get(text(sub.category));
    if (group && text(sub.name)) group.options.push(text(sub.name));
  }
  return [...groups.values()].filter((group) => group.options.length);
}
async function playlists({ category, order, cursor, limit }) {
  const cat = category || "\u5168\u90E8";
  if (order === "quality") {
    const data2 = await neteaseRequest("/playlist/highquality/list", { cat, limit, lasttime: Number(cursor) || 0, total: true });
    const items2 = rows(data2.playlists).map((item) => mapPlaylist(item, category || "\u7CBE\u54C1"));
    return { items: items2, total: num(data2.total) ?? items2.length, hasMore: data2.more === true, cursor: text(data2.lasttime) || void 0 };
  }
  const offset = Number(cursor) || 0;
  const data = await neteaseRequest("/playlist/list", { cat, order: "hot", limit, offset, total: true });
  const items = rows(data.playlists).map((item) => mapPlaylist(item, category || void 0));
  const total = num(data.total) ?? offset + items.length;
  const hasMore = data.more === true || offset + items.length < total;
  return { items, total, hasMore, cursor: hasMore ? String(offset + items.length) : void 0 };
}

// ../cocomusic/src/server/music/netease/search.ts
var TYPE_CODES = { song: 1, album: 10, artist: 100, playlist: 1e3 };
async function search(keyword, type, offset, limit) {
  const data = await neteaseEapi("/api/cloudsearch/pc", { s: keyword, type: TYPE_CODES[type], limit, offset, total: true });
  const result = record(data.result);
  const page = (items, total) => {
    const count = num(total) ?? offset + items.length;
    return { items, total: count, hasMore: items.length > 0 && offset + items.length < count };
  };
  switch (type) {
    case "album":
      return { type, ...page(rows(result.albums).map(mapAlbum), result.albumCount) };
    case "artist":
      return { type, ...page(rows(result.artists).map(mapArtist), result.artistCount) };
    case "playlist":
      return { type, ...page(rows(result.playlists).map((item) => mapPlaylist(item)), result.playlistCount) };
    default:
      return { type: "song", ...page(rows(result.songs).map((song) => mapTrack(song)), result.songCount) };
  }
}
async function bestMatch(keyword) {
  const data = await neteaseRequest("/search/suggest/multimatch", { type: 1, s: keyword });
  const result = record(data.result);
  const artist = rows(result.artist)[0];
  const album = rows(result.album)[0];
  const playlist = rows(result.playlist)[0];
  return {
    artist: artist ? mapArtist(artist) : void 0,
    album: album ? mapAlbum(album) : void 0,
    playlist: playlist ? mapPlaylist(playlist) : void 0
  };
}
async function suggest(keyword) {
  const [web, keywords] = await Promise.all([
    neteaseRequest("/search/suggest/web", { s: keyword }),
    neteaseRequest("/search/suggest/keyword", { s: keyword }).catch(() => ({}))
  ]);
  const result = record(web.result);
  const completions = rows(record(keywords.result).allMatch).map((item) => text(item.keyword)).filter(Boolean);
  return {
    keywords: [...new Set(completions)].slice(0, 8),
    songs: rows(result.songs).slice(0, 4).map((song) => mapTrack(song)),
    artists: rows(result.artists).slice(0, 3).map(mapArtist),
    albums: rows(result.albums).slice(0, 3).map(mapAlbum),
    playlists: rows(result.playlists).slice(0, 3).map((item) => mapPlaylist(item))
  };
}
async function searchDiscovery() {
  const [hot, placeholder] = await Promise.all([
    neteaseRequest("/hotsearchlist/get"),
    neteaseEapi("/api/search/defaultkeyword/get").catch(() => ({}))
  ]);
  const badges = { 1: "hot", 4: "new", 5: "up" };
  return {
    placeholder: text(record(placeholder.data).realkeyword) || void 0,
    hot: rows(hot.data).slice(0, 20).map((item) => ({
      keyword: text(item.searchWord),
      score: num(item.score),
      note: text(item.content) || void 0,
      badge: badges[Number(item.iconType)]
    })).filter((item) => item.keyword)
  };
}

// ../cocomusic/src/server/music/netease/comments.ts
var THREAD_PREFIX = { song: "R_SO_4_", playlist: "A_PL_0_", album: "R_AL_3_" };
var threadId = (target, id) => `${THREAD_PREFIX[target]}${id}`;
var sortTypes = { recommend: 99, hot: 2, latest: 3 };
var selfId = () => session.get("netease")?.profile?.id;
function mapComment(item, self = selfId()) {
  const user = record(item.user);
  const replied = rows(item.beReplied)[0];
  const repliedUser = record(replied?.user);
  return {
    id: text(item.commentId),
    content: text(item.content),
    time: num(item.time) ?? 0,
    likedCount: num(item.likedCount) ?? 0,
    replyCount: num(item.replyCount ?? record(item.showFloorComment).replyCount) || void 0,
    location: text(record(item.ipLocation).location) || void 0,
    user: {
      id: text(user.userId),
      nickname: text(user.nickname) || "\u7F51\u6613\u4E91\u7528\u6237",
      avatar: image(user.avatarUrl, 80),
      vip: Number(user.vipType) > 0
    },
    replyTo: replied && text(replied.content) ? { nickname: text(repliedUser.nickname) || "\u7F51\u6613\u4E91\u7528\u6237", content: text(replied.content) } : void 0,
    liked: item.liked === true,
    mine: Boolean(self) && text(user.userId) === self
  };
}
async function comments(id, sort, cursor, limit, target = "song") {
  const [pageText, upstream = ""] = (cursor ?? "").split(/:(.*)/s);
  const pageNo = Math.max(1, Number(pageText) || 1);
  const offset = (pageNo - 1) * limit;
  const sortType = sortTypes[sort];
  const upstreamCursor = sortType === 99 ? offset : sortType === 2 ? `normalHot#${offset}` : upstream || "0";
  const data = await neteaseEapi("/api/v2/resource/comments", {
    threadId: threadId(target, id),
    pageNo,
    showInner: true,
    pageSize: limit,
    cursor: upstreamCursor,
    sortType
  });
  const body = record(data.data);
  const self = selfId();
  const items = rows(body.comments).map((item) => mapComment(item, self));
  const hasMore = Boolean(body.hasMore) && items.length > 0;
  return {
    items,
    total: num(body.totalCount) ?? items.length,
    hasMore,
    cursor: hasMore ? `${pageNo + 1}:${text(body.cursor)}` : void 0
  };
}
async function commentReplies(target, id, commentId, _floor, cursor, limit) {
  const data = await neteaseRequest("/resource/comment/floor/get", {
    parentCommentId: commentId,
    threadId: threadId(target, id),
    time: Number(cursor) || -1,
    limit
  });
  const body = record(data.data);
  const self = selfId();
  const items = rows(body.comments).map((item) => {
    const comment = mapComment(item, self);
    const replied = rows(item.beReplied)[0];
    return text(replied?.beRepliedCommentId) === commentId ? { ...comment, replyTo: void 0 } : comment;
  });
  const hasMore = Boolean(body.hasMore) && items.length > 0;
  return { items, total: num(body.totalCount) ?? items.length, hasMore, cursor: hasMore ? String(num(body.time) ?? "") : void 0 };
}
function requireLogin() {
  if (!session.get("netease")?.cookie.MUSIC_U) throw new NeteaseError("\u8BF7\u5148\u767B\u5F55\u7F51\u6613\u4E91\u97F3\u4E50\u8D26\u53F7", 401);
}
var commentActions = {
  async post(target, id, content, replyTo) {
    requireLogin();
    const data = await neteaseRequest(`/resource/comments/${replyTo ? "reply" : "add"}`, {
      threadId: threadId(target, id),
      content,
      ...replyTo ? { commentId: replyTo } : {}
    });
    const comment = record(data.comment);
    return text(comment.commentId) ? mapComment(comment) : void 0;
  },
  async remove(target, id, commentId) {
    requireLogin();
    await neteaseRequest("/resource/comments/delete", { threadId: threadId(target, id), commentId });
  },
  async like(target, id, commentId, like) {
    requireLogin();
    await neteaseRequest(`/v1/comment/${like ? "like" : "unlike"}`, { threadId: threadId(target, id), commentId });
  }
};

// ../cocomusic/src/server/music/lrc.ts
var STAMP = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
function jsonLine(line) {
  if (!line.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(line);
    if (typeof parsed.t !== "number" || !Array.isArray(parsed.c)) return null;
    const text4 = parsed.c.map((part) => part && typeof part === "object" && typeof part.tx === "string" ? part.tx : "").join("");
    return { time: parsed.t / 1e3, text: text4.trim() };
  } catch {
    return null;
  }
}
function parseLrc(source) {
  const timed = [];
  const plain = [];
  for (const raw of source.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const json = jsonLine(line);
    if (json) {
      timed.push(json);
      continue;
    }
    const stamps = [];
    let rest = line;
    for (; ; ) {
      STAMP.lastIndex = 0;
      const match = STAMP.exec(rest);
      if (!match || match.index !== 0) break;
      const fraction = match[3] ? Number(match[3]) / 10 ** match[3].length : 0;
      stamps.push(Number(match[1]) * 60 + Number(match[2]) + fraction);
      rest = rest.slice(match[0].length);
    }
    if (stamps.length) {
      for (const time of stamps) timed.push({ time, text: rest.trim() });
    } else if (!/^\[[a-z]+:.*\]$/i.test(line)) {
      plain.push(line);
    }
  }
  timed.sort((a, b2) => a.time - b2.time);
  return { timed, plain };
}
function buildLyrics(original, translated = "") {
  const { timed, plain } = parseLrc(original);
  const lines = timed.filter((line) => line.text);
  if (!lines.length) {
    return { lines: plain.map((text4) => ({ time: 0, text: text4 })), synced: false };
  }
  const translations = parseLrc(translated).timed.filter((line) => line.text && line.text !== "//");
  const result = lines.map((line) => ({ time: line.time, text: line.text }));
  let cursor = 0;
  for (const line of result) {
    while (cursor < translations.length && translations[cursor].time < line.time - 0.05) cursor += 1;
    const match = translations[cursor];
    if (match && Math.abs(match.time - line.time) <= 0.05) {
      line.translation = match.text;
      cursor += 1;
    }
  }
  return { lines: result, synced: true };
}
function parseWordLyrics(source) {
  const lines = [];
  for (const raw of source.replace(/\r\n?/g, "\n").split("\n")) {
    const head = /^\[(\d+),(\d+)\](.*)$/.exec(raw.trim());
    if (!head) continue;
    const lineStart = Number(head[1]);
    const body = head[3];
    const words = [];
    const pattern = /[<(](\d+),(\d+),-?\d+[>)]([^<(]*)/g;
    let match;
    while (match = pattern.exec(body)) {
      const relative = body[match.index] === "<";
      const startMs = relative ? lineStart + Number(match[1]) : Number(match[1]);
      words.push({ start: startMs / 1e3, end: (startMs + Number(match[2])) / 1e3, text: match[3] });
    }
    const text4 = words.map((word) => word.text).join("").trim();
    if (!text4) continue;
    lines.push({ time: lineStart / 1e3, text: text4, words: words.filter((word) => word.text) });
  }
  return lines.sort((a, b2) => a.time - b2.time);
}
function attachWords(lines, timed) {
  if (!timed.length) return lines;
  let cursor = 0;
  return lines.map((line) => {
    while (cursor < timed.length && timed[cursor].time < line.time - 0.6) cursor += 1;
    const match = timed[cursor];
    if (match && Math.abs(match.time - line.time) <= 0.6 && match.words?.length) {
      cursor += 1;
      return { ...line, words: match.words };
    }
    return line;
  });
}

// ../cocomusic/src/server/music/netease/playback.ts
async function playbackItem(id, quality) {
  const data = await neteaseEapi("/api/song/enhance/player/url/v1", { ids: `[${id}]`, level: quality, encodeType: "flac" });
  return rows(data.data).find((row) => text(row.id) === id);
}
function playbackSource(id, item) {
  const url = text(item?.url).replace(/^http:/, "https:");
  if (!item || !url) {
    const code = num(item?.code);
    if (code === 404) throw new PlaybackUnavailableError("\u8BE5\u6B4C\u66F2\u6682\u65E0\u7248\u6743\uFF0C\u65E0\u6CD5\u64AD\u653E", 404);
    if ((code === 403 || code === -110 || code === 200) && [1, 4].includes(Number(item?.fee))) {
      throw new PlaybackUnavailableError("\u8BE5\u6B4C\u66F2\u9700\u8981\u4F1A\u5458\u6216\u8D2D\u4E70\u540E\u64AD\u653E", 403);
    }
    throw new NeteaseError("\u6682\u65F6\u65E0\u6CD5\u83B7\u53D6\u64AD\u653E\u5730\u5740\uFF0C\u53EF\u80FD\u9700\u8981\u767B\u5F55\u6216\u4F1A\u5458", 404);
  }
  return audioSource(id, item, url);
}
function audioSource(id, item, url) {
  const result = { id, url, bitrate: num(item.br), level: text(item.level) || void 0 };
  if (item.freeTrialInfo == null) return result;
  const { start: rawStart, end: rawEnd } = record(item.freeTrialInfo);
  const start = num(rawStart);
  const end = num(rawEnd);
  if (start === void 0 || end === void 0 || start < 0 || end <= start) {
    throw new NeteaseError("\u7F51\u6613\u4E91\u97F3\u4E50\u8FD4\u56DE\u7684\u8BD5\u542C\u7247\u6BB5\u4FE1\u606F\u65E0\u6548");
  }
  return { ...result, trial: { start, end } };
}
async function songSource(id, quality = "exhigh") {
  const [item, chorusRaw] = await Promise.all([
    playbackItem(id, quality),
    neteaseEapi("/api/song/chorus", { id: `[${id}]` }, { auth: false }).catch(() => ({}))
  ]);
  const chorusEntry = rows(chorusRaw.chorus)[0];
  const cStart = num(chorusEntry?.startTime);
  const cEnd = num(chorusEntry?.endTime);
  const chorus = cStart !== void 0 && cEnd !== void 0 && cEnd > cStart ? { start: Math.round(cStart / 1e3), end: Math.round(cEnd / 1e3) } : void 0;
  return { ...playbackSource(id, item), ...chorus ? { chorus } : {} };
}
async function downloadSource(id, quality = "exhigh") {
  const data = await neteaseEapi("/api/song/enhance/download/url/v1", { id, level: quality, immerseType: "c51" });
  const item = record(data.data);
  const url = text(item.url).replace(/^http:/, "https:");
  if (url) return audioSource(id, item, url);
  if (item.url === null || item.url === "" || [403, -105, -110].includes(Number(item.code))) {
    const playable = await playbackItem(id, quality);
    const stream = text(playable?.url).replace(/^http:/, "https:");
    if (playable && stream) return audioSource(id, playable, stream);
    throw new DownloadUnavailableError("\u5F53\u524D\u8D26\u53F7\u5728\u6B64\u97F3\u8D28\u4E0B\u6CA1\u6709\u53EF\u4FDD\u5B58\u7684\u97F3\u9891", 403);
  }
  throw new NeteaseError("\u7F51\u6613\u4E91\u97F3\u4E50\u672A\u8FD4\u56DE\u6709\u6548\u7684\u4E0B\u8F7D\u4FE1\u606F\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
}
async function lyrics(id) {
  const data = await neteaseEapi("/api/song/lyric/v1", { id, cp: false, tv: 0, lv: 0, rv: 0, kv: 0, yv: 0, ytv: 0, yrv: 0 });
  if (data.pureMusic === true || data.nolyric === true) return { lines: [], synced: false, instrumental: true };
  const built = buildLyrics(text(record(data.lrc).lyric), text(record(data.tlyric).lyric));
  const words = parseWordLyrics(text(record(data.yrc).lyric));
  return words.length && built.synced ? { ...built, lines: attachWords(built.lines, words) } : built;
}
async function songStats(id) {
  const [likes, thread] = await Promise.allSettled([
    neteaseEapi("/api/song/red/count", { songId: id }, { auth: false }),
    comments(id, "latest", void 0, 1)
  ]);
  return {
    likeCount: likes.status === "fulfilled" ? num(record(likes.value.data).count) : void 0,
    commentCount: thread.status === "fulfilled" ? thread.value.total : void 0
  };
}

// ../cocomusic/src/server/music/netease/provider.ts
var neteaseProvider = {
  source: SOURCE,
  songSource,
  downloadSource,
  lyrics,
  songStats,
  comments,
  commentReplies,
  commentActions,
  featured,
  personalFm,
  dailySongs,
  newReleases,
  artists: topArtists,
  charts,
  categories,
  playlists,
  playlistDetail,
  albumDetail,
  search,
  bestMatch,
  suggest,
  searchDiscovery,
  artistInfo,
  artistBiography,
  artistSongs,
  artistAlbums,
  account: neteaseAccount
};

// ../cocomusic/src/server/music/qq/client.ts
var import_node_crypto5 = require("node:crypto");
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
var TIMEOUT_MS2 = 12e3;
var REQUEST_KEY = Buffer.from("bd305f10d0ff74b6ef54dab835b5e1cf", "hex");
var RESPONSE_KEY = Buffer.from("7a3f8c1d5e9b2f0a6c4d7e8b1f3a5c9d0e2b6f4a81", "hex");
function encrypt(json) {
  const iv = (0, import_node_crypto5.randomBytes)(12);
  const cipher = (0, import_node_crypto5.createCipheriv)("aes-128-gcm", REQUEST_KEY, iv, { authTagLength: 16 });
  const ct = Buffer.concat([cipher.update(json, "utf8"), cipher.final()]);
  return Buffer.concat([iv, ct, cipher.getAuthTag()]).toString("base64");
}
function decrypt(buffer) {
  const out = Buffer.allocUnsafe(buffer.length);
  for (let i = 0; i < buffer.length; i += 1) out[i] = buffer[i] ^ RESPONSE_KEY[i % RESPONSE_KEY.length];
  return out.toString("utf8");
}
function zzcSign(payload) {
  const hash = (0, import_node_crypto5.createHash)("sha1").update(payload).digest("hex").toUpperCase();
  const part1 = [23, 14, 6, 36, 16, 40, 7, 19].filter((i) => i < 40).map((i) => hash[i]).join("");
  const part2 = [16, 1, 32, 12, 19, 27, 8, 5].map((i) => hash[i]).join("");
  const scramble = [89, 39, 179, 150, 218, 82, 58, 252, 177, 52, 186, 123, 120, 64, 242, 133, 143, 161, 121, 179];
  const part3 = Buffer.from(scramble.map((value, i) => value ^ Number.parseInt(hash.slice(i * 2, i * 2 + 2), 16))).toString("base64").replace(/[/+=]/g, "");
  return `zzc${part1}${part3}${part2}`.toLowerCase();
}
var QQError = class extends CatalogError {
  constructor(message, status = 502, code) {
    super(message, status);
    this.code = code;
  }
  code;
};
function auth() {
  const cookie = session.get("qq")?.cookie;
  const uin = cookie?.uin?.replace(/^o0*/, "") ?? "";
  return uin && cookie?.qm_keyst ? { uin, key: cookie.qm_keyst } : null;
}
function gtk(key) {
  let hash = 5381;
  for (let i = 0; i < key.length; i += 1) hash += (hash << 5) + key.charCodeAt(i);
  return hash & 2147483647;
}
async function qqBatch(requests, options = {}) {
  const login = options.auth === false ? null : auth();
  const body = {
    comm: {
      cv: 4747474,
      ct: 24,
      format: "json",
      inCharset: "utf-8",
      outCharset: "utf-8",
      notice: 0,
      platform: "yqq.json",
      needNewCode: 1,
      // The desktop feed includes the radio, companion and themed playlists in one shelf.
      ...options.desktopFeed ? { ct: 20, cv: 111005, platform: "mac" } : {},
      uin: login ? Number(login.uin) : 0,
      g_tk_new_20200303: login ? gtk(login.key) : 5381,
      g_tk: login ? gtk(login.key) : 5381,
      // Without tmeLoginType the gateway treats the musickey as anonymous, so VIP
      // rights (full streams, high quality) are not applied. QQ-account keys
      // start with "Q_H_L", WeChat ones with "W_X": 2 = QQ, 1 = WeChat.
      ...login ? { authst: login.key, qq: login.uin, tmeAppID: "qqmusic", tmeLoginType: login.key.startsWith("W_X") ? 1 : 2 } : {}
    },
    ...requests
  };
  const json = JSON.stringify(body);
  let response;
  try {
    response = await fetch(`https://u6.y.qq.com/cgi-bin/musics.fcg?_=${Date.now()}&encoding=ag-1&sign=${zzcSign(json)}`, {
      method: "POST",
      body: encrypt(json),
      headers: {
        "Content-Type": "text/plain",
        Accept: "application/octet-stream",
        Referer: "https://y.qq.com/",
        "User-Agent": UA,
        ...login ? { Cookie: `uin=o${login.uin}; qm_keyst=${login.key}; qqmusic_key=${login.key}` } : {}
      },
      signal: AbortSignal.timeout(TIMEOUT_MS2),
      cache: "no-store"
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    throw new QQError(timedOut ? "QQ \u97F3\u4E50\u8BF7\u6C42\u8D85\u65F6\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5" : "\u65E0\u6CD5\u8FDE\u63A5 QQ \u97F3\u4E50\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC", 504);
  }
  if (!response.ok) throw new QQError(`QQ \u97F3\u4E50\u8FD4\u56DE\u5F02\u5E38\u72B6\u6001\uFF08${response.status}\uFF09`);
  let parsed;
  try {
    parsed = JSON.parse(decrypt(Buffer.from(await response.arrayBuffer())));
  } catch {
    throw new QQError("QQ \u97F3\u4E50\u8FD4\u56DE\u4E86\u65E0\u6CD5\u89E3\u6790\u7684\u6570\u636E");
  }
  if (Number(parsed.code) !== 0) throw new QQError(`QQ \u97F3\u4E50\u63A5\u53E3\u9519\u8BEF\uFF08${String(parsed.code)}\uFF09`);
  return parsed;
}
async function qqRequest(module2, method, param, options = {}) {
  const parsed = await qqBatch({ req_0: { module: module2, method, param } }, options);
  const result = parsed.req_0 ?? {};
  const code = Number(result.code ?? 0);
  if (code !== 0 && !options.okCodes?.includes(code)) {
    if (code === 1e3) throw new QQError("\u8BF7\u5148\u767B\u5F55 QQ \u97F3\u4E50\u8D26\u53F7", 401, code);
    throw new QQError(`QQ \u97F3\u4E50\u63A5\u53E3\u9519\u8BEF\uFF08${code}\uFF09`, 502, code);
  }
  return result.data ?? {};
}
async function qqLegacy(url) {
  let response;
  try {
    response = await fetch(url, { headers: { Referer: "https://y.qq.com/", "User-Agent": UA }, signal: AbortSignal.timeout(TIMEOUT_MS2), cache: "no-store" });
  } catch {
    throw new QQError("\u65E0\u6CD5\u8FDE\u63A5 QQ \u97F3\u4E50\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC", 504);
  }
  if (!response.ok) throw new QQError(`QQ \u97F3\u4E50\u8FD4\u56DE\u5F02\u5E38\u72B6\u6001\uFF08${response.status}\uFF09`);
  const text4 = await response.text();
  const json = text4.trim().replace(/^[\w.]+\(([\s\S]*)\);?$/, "$1");
  try {
    return JSON.parse(json);
  } catch {
    throw new QQError("QQ \u97F3\u4E50\u8FD4\u56DE\u4E86\u65E0\u6CD5\u89E3\u6790\u7684\u6570\u636E");
  }
}

// ../cocomusic/src/server/music/qq/mappers.ts
var record2 = (value) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
var rows2 = (value) => Array.isArray(value) ? value.map(record2) : [];
var text2 = (value) => typeof value === "string" || typeof value === "number" ? String(value) : "";
var num2 = (value) => value !== null && value !== "" && value !== void 0 && Number.isFinite(Number(value)) ? Number(value) : void 0;
var SOURCE2 = "qq";
var albumCover = (mid, size = 300) => text2(mid) ? `https://y.gtimg.cn/music/photo_new/T002R${size}x${size}M000${text2(mid)}.jpg` : void 0;
var singerAvatar = (mid, size = 300) => text2(mid) ? `https://y.gtimg.cn/music/photo_new/T001R${size}x${size}M000${text2(mid)}.jpg` : void 0;
function https(url) {
  const value = text2(url).replace(/^http:\/\//, "https://");
  return value.startsWith("https://") ? value : void 0;
}
var songKey = (mid, id) => text2(id) ? `${text2(mid)}.${text2(id)}` : text2(mid);
function splitSongKey(key) {
  const [mid, id] = key.split(".");
  return { mid, id: id || void 0 };
}
function mapTrack2(raw) {
  const song = record2(raw.songInfo ?? raw.track ?? raw);
  const album = record2(song.album);
  const artists = rows2(song.singer).map((singer) => ({ id: text2(singer.mid), name: text2(singer.name) })).filter((artist) => artist.name);
  const pay = record2(song.pay);
  return {
    id: songKey(song.mid, song.id),
    source: SOURCE2,
    title: text2(song.name ?? song.title) || "\u672A\u77E5\u6B4C\u66F2",
    artist: artists.map((artist) => artist.name).join(" / ") || "\u672A\u77E5\u6B4C\u624B",
    artists,
    album: text2(album.name ?? album.title) || void 0,
    albumId: text2(album.mid) || void 0,
    cover: albumCover(album.mid),
    duration: num2(song.interval),
    // pay_play 1: playback needs a membership or purchase (a preview clip is still available).
    vip: Number(pay.pay_play) === 1
  };
}
function mapPlaylistBasic(raw, tag) {
  const basic = record2(raw.basic ?? raw.Playlist ?? raw);
  const inner = record2(basic.basic ?? basic);
  const cover = record2(inner.cover);
  const creator = record2(inner.creator);
  return {
    id: text2(inner.tid ?? inner.dissid ?? inner.id),
    source: SOURCE2,
    name: text2(inner.title ?? inner.dissname ?? inner.name),
    cover: https(cover.default_url ?? cover.big_url ?? inner.imgurl ?? inner.picurl),
    trackCount: num2(inner.song_cnt ?? inner.song_count ?? inner.songnum),
    playCount: num2(inner.play_cnt ?? inner.listennum),
    creator: text2(creator.nick ?? creator.name) || void 0,
    tag
  };
}
function mapAlbum2(raw) {
  const singers = rows2(raw.singers ?? raw.singer_list ?? raw.singer).map((item) => text2(item.name ?? item.singer_name)).filter(Boolean);
  const mid = text2(raw.albumMid ?? raw.mid ?? raw.albumMID ?? raw.album_mid);
  const date = text2(raw.publishDate ?? raw.release_time ?? raw.publicTime ?? raw.publish_date);
  return {
    id: mid,
    source: SOURCE2,
    name: text2(raw.albumName ?? raw.name ?? raw.album_name),
    artist: singers.join(" / ") || text2(raw.singerName ?? raw.singer_name) || "\u672A\u77E5\u6B4C\u624B",
    cover: albumCover(mid),
    trackCount: num2(raw.totalNum ?? raw.song_count ?? raw.songNum),
    publishTime: date ? Date.parse(date) || void 0 : void 0
  };
}
function mapArtist2(raw) {
  const mid = text2(raw.singer_mid ?? raw.singerMID ?? raw.mid);
  return {
    id: mid,
    source: SOURCE2,
    name: text2(raw.singer_name ?? raw.singerName ?? raw.name),
    avatar: https(raw.singer_pic ?? raw.singerPic ?? raw.pic)?.replace(/\.webp$/, ".jpg") ?? singerAvatar(mid),
    songCount: num2(raw.songNum ?? raw.song_num),
    albumCount: num2(raw.albumNum ?? raw.album_num)
  };
}

// ../cocomusic/src/server/music/qq/auth.ts
var REFRESH_AFTER_MS = 12 * 60 * 6e4;
var EXPIRED_CODES = /* @__PURE__ */ new Set([1e3, 104400, 104401]);
var refreshing = null;
async function qqLoginValid() {
  try {
    const parsed = await qqBatch({ req_0: { module: "music.UserInfo.userInfoServer", method: "GetLoginUserInfo", param: {} } });
    const code = Number(parsed.req_0?.code ?? 0);
    if (code === 0) return true;
    return EXPIRED_CODES.has(code) ? false : null;
  } catch {
    return null;
  }
}
function qqRefreshLogin() {
  refreshing ??= (async () => {
    const cookie = session.get("qq")?.cookie;
    if (!cookie?.uin || !cookie.qm_keyst || !(cookie.refresh_key || cookie.refresh_token)) return false;
    const wechat = cookie.qm_keyst.startsWith("W_X");
    const param = wechat ? { openid: cookie.openid ?? "", refresh_token: cookie.refresh_token ?? "", str_musicid: cookie.uin, musickey: cookie.qm_keyst, unionid: cookie.unionid ?? "", refresh_key: cookie.refresh_key ?? "", loginMode: 2 } : { openid: cookie.openid ?? "", access_token: cookie.access_token ?? "", refresh_token: cookie.refresh_token ?? "", expired_in: Number(cookie.expired_at) || 0, musicid: Number(cookie.uin), musickey: cookie.qm_keyst, refresh_key: cookie.refresh_key ?? "", loginMode: 2 };
    try {
      const data = await qqRequest("music.login.LoginServer", "Login", param);
      const musickey = text2(data.musickey);
      const live = session.get("qq")?.cookie;
      if (!musickey || live?.uin !== cookie.uin || live?.qm_keyst !== cookie.qm_keyst) return false;
      session.updateCookie("qq", {
        qm_keyst: musickey,
        ...Object.fromEntries(["openid", "unionid", "access_token", "refresh_token", "refresh_key", "encryptUin", "expired_at", "musickeyCreateTime", "keyExpiresIn"].map((name) => [name, text2(data[name])])),
        refreshed_at: String(Date.now())
      });
      return true;
    } catch {
      return false;
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}
function refreshDue(cookie, savedAt) {
  const created2 = Number(cookie.musickeyCreateTime) * 1e3;
  const lifetime = Number(cookie.keyExpiresIn) * 1e3;
  if (created2 && lifetime) return Date.now() > created2 + lifetime / 2;
  const last = Number(cookie.refreshed_at) || savedAt;
  return Date.now() - last > REFRESH_AFTER_MS;
}
async function qqEnsureLogin() {
  const stored = session.get("qq");
  if (!stored?.cookie.uin || !stored.cookie.qm_keyst) return "none";
  const renewed = refreshDue(stored.cookie, stored.savedAt) && await qqRefreshLogin();
  const valid = await qqLoginValid();
  if (valid === true) return renewed ? "renewed" : "ok";
  if (valid === null) return "unknown";
  if (await qqRefreshLogin() && await qqLoginValid() !== false) return "renewed";
  session.clear("qq", { expired: true });
  return "expired";
}

// ../cocomusic/src/server/music/qq/login.ts
var import_node_crypto6 = require("node:crypto");
var APPID = 716027609;
var DAID = 383;
var PT_3RD_AID = 100497308;
var S_URL = "https://graph.qq.com/oauth2.0/login_jump";
var YQQ_REDIRECT_URI = `https://y.qq.com/portal/wx_redirect.html?login_type=1&surl=${encodeURIComponent("https://y.qq.com/?ADTAG=myqq#type=index")}`;
var XLOGIN_URL = `https://xui.ptlogin2.qq.com/cgi-bin/xlogin?appid=${APPID}&daid=${DAID}&style=33&login_text=%E7%99%BB%E5%BD%95&hide_title_bar=1&hide_border=1&target=self&s_url=${encodeURIComponent(S_URL)}&pt_3rd_aid=${PT_3RD_AID}&pt_feedback_link=${encodeURIComponent(`https://support.qq.com/products/77942?customInfo=.appid${PT_3RD_AID}`)}&theme=2&verify_theme=`;
var UA2 = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
var HARD_TTL = 13e4;
var IDLE_TTL = 2e4;
var Jar = class {
  cookies = /* @__PURE__ */ new Map();
  set(header, url) {
    const [pair, ...attrs] = header.split(";");
    const eq = pair.indexOf("=");
    if (eq <= 0) return;
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    const domainAttr = attrs.map((item) => item.trim()).find((item) => /^domain=/i.test(item));
    const domain = (domainAttr ? domainAttr.slice(7) : new URL(url).hostname).replace(/^\./, "").toLowerCase();
    if (!value) {
      this.cookies.delete(`${domain}|${name}`);
      return;
    }
    this.cookies.set(`${domain}|${name}`, { value, domain });
  }
  header(url) {
    const host = new URL(url).hostname.toLowerCase();
    const parts = [];
    for (const [key, cookie] of this.cookies) {
      if (host === cookie.domain || host.endsWith(`.${cookie.domain}`)) parts.push(`${key.split("|")[1]}=${cookie.value}`);
    }
    return parts.join("; ");
  }
  get(name, domain) {
    for (const [key, cookie] of this.cookies) if (key.endsWith(`|${name}`) && (cookie.domain === domain || domain.endsWith(`.${cookie.domain}`) || cookie.domain.endsWith(domain))) return cookie.value;
    return "";
  }
  setRaw(name, value, domain) {
    this.cookies.set(`${domain}|${name}`, { value, domain });
  }
};
var sessions = /* @__PURE__ */ new Map();
function gc() {
  const now = Date.now();
  for (const [key, item] of sessions) if (now - item.createdAt > HARD_TTL || now - item.lastPollAt > IDLE_TTL) sessions.delete(key);
}
var hash33 = (value) => {
  let e = 0;
  for (let i = 0; i < value.length; i += 1) {
    e += (e << 5) + value.charCodeAt(i);
    e &= 2147483647;
  }
  return e;
};
var gtk2 = (key) => {
  let hash = 5381;
  for (let i = 0; i < key.length; i += 1) hash += (hash << 5) + key.charCodeAt(i);
  return hash & 2147483647;
};
async function go(session2, url, init = {}) {
  let current2 = url;
  let method = init.method ?? "GET";
  let body = init.body;
  let redirects = init.maxRedirects ?? 5;
  for (; ; ) {
    const response = await fetch(current2, {
      method,
      body,
      redirect: "manual",
      headers: { "User-Agent": UA2, "Accept-Language": "zh-CN,zh;q=0.9", ...init.headers, Cookie: session2.jar.header(current2) },
      signal: AbortSignal.timeout(2e4)
    });
    for (const cookie of response.headers.getSetCookie?.() ?? []) session2.jar.set(cookie, current2);
    const location = response.headers.get("location");
    if (redirects > 0 && location && [301, 302, 303, 307, 308].includes(response.status)) {
      current2 = new URL(location, current2).toString();
      if (response.status === 302 || response.status === 303) {
        method = "GET";
        body = void 0;
      }
      redirects -= 1;
      continue;
    }
    return { response, url: current2 };
  }
}
async function qqQrStart() {
  gc();
  const key = (0, import_node_crypto6.randomUUID)().toUpperCase();
  const session2 = { jar: new Jar(), createdAt: Date.now(), lastPollAt: Date.now(), busy: false };
  sessions.set(key, session2);
  await go(session2, XLOGIN_URL, { headers: { Referer: "https://xui.ptlogin2.qq.com/" } });
  const { response } = await go(session2, `https://xui.ptlogin2.qq.com/ssl/ptqrshow?appid=${APPID}&e=2&l=M&s=3&d=72&v=4&t=${Math.random()}&daid=${DAID}&pt_3rd_aid=${PT_3RD_AID}&u1=${encodeURIComponent(S_URL)}`, { headers: { Referer: XLOGIN_URL } });
  if (!response.ok) {
    sessions.delete(key);
    throw new QQError("\u83B7\u53D6 QQ \u767B\u5F55\u4E8C\u7EF4\u7801\u5931\u8D25");
  }
  const qrsig = session2.jar.get("qrsig", "ptlogin2.qq.com");
  if (!qrsig) {
    sessions.delete(key);
    throw new QQError("\u83B7\u53D6 QQ \u767B\u5F55\u4E8C\u7EF4\u7801\u5931\u8D25");
  }
  session2.ptqrtoken = hash33(qrsig);
  const image3 = Buffer.from(await response.arrayBuffer()).toString("base64");
  return { key, image: `data:image/png;base64,${image3}` };
}
async function qqQrPoll(key) {
  gc();
  const session2 = sessions.get(key);
  if (!session2) return { status: "expired" };
  session2.lastPollAt = Date.now();
  if (session2.busy) return { status: "scanned" };
  if (!session2.checkSigUrl) {
    const params = new URLSearchParams({
      u1: S_URL,
      ptqrtoken: String(session2.ptqrtoken),
      ptredirect: "0",
      h: "1",
      t: "1",
      g: "1",
      from_ui: "1",
      ptlang: "2052",
      action: `0-0-${Date.now()}`,
      js_ver: "25100115",
      js_type: "1",
      login_sig: session2.jar.get("pt_login_sig", "ptlogin2.qq.com"),
      pt_uistyle: "40",
      aid: String(APPID),
      daid: String(DAID),
      pt_3rd_aid: String(PT_3RD_AID),
      pt_js_version: "28d22679"
    });
    const { response } = await go(session2, `https://xui.ptlogin2.qq.com/ssl/ptqrlogin?${params}`, { headers: { Referer: XLOGIN_URL } });
    const parts = [...(await response.text()).matchAll(/'([^']*)'/g)].map((match) => match[1]);
    const code = parts[0];
    if (code === "66") return { status: "waiting" };
    if (code === "67") return { status: "scanned" };
    if (code !== "0" || !parts[2]) {
      sessions.delete(key);
      return { status: "expired" };
    }
    session2.checkSigUrl = parts[2];
  }
  session2.busy = true;
  try {
    await go(session2, session2.checkSigUrl, { headers: { Referer: "https://xui.ptlogin2.qq.com/" }, maxRedirects: 8 });
    const pskey = session2.jar.get("p_skey", "graph.qq.com");
    const state = Math.random().toString(36).slice(2);
    const ui = session2.jar.get("ui", "graph.qq.com") || (0, import_node_crypto6.randomUUID)().toUpperCase();
    session2.jar.setRaw("ui", ui, "graph.qq.com");
    const showUrl = `https://graph.qq.com/oauth2.0/show?${new URLSearchParams({ which: "Login", display: "pc", response_type: "code", client_id: String(PT_3RD_AID), redirect_uri: YQQ_REDIRECT_URI, state, scope: "get_user_info,get_app_friends" })}`;
    await go(session2, showUrl, { headers: { Referer: "https://graph.qq.com/" } });
    const form = new URLSearchParams({
      response_type: "code",
      client_id: String(PT_3RD_AID),
      redirect_uri: YQQ_REDIRECT_URI,
      scope: "get_user_info,get_app_friends",
      state,
      switch: "",
      from_ptlogin: "1",
      src: "1",
      update_auth: "1",
      openapi: "1010_1030",
      g_tk: String(pskey ? gtk2(pskey) : 5381),
      auth_time: String(Date.now()),
      ui
    });
    const { response: auth2 } = await go(session2, "https://graph.qq.com/oauth2.0/authorize", {
      method: "POST",
      body: form.toString(),
      maxRedirects: 0,
      headers: { Origin: "https://graph.qq.com", Referer: showUrl, "Content-Type": "application/x-www-form-urlencoded" }
    });
    const code = new URL(auth2.headers.get("location") ?? "", "https://graph.qq.com").searchParams.get("code");
    if (!code) throw new QQError("QQ \u6388\u6743\u5931\u8D25\uFF0C\u8BF7\u91CD\u65B0\u626B\u7801");
    const exchange = await fetch("https://u.y.qq.com/cgi-bin/musicu.fcg", {
      method: "POST",
      body: JSON.stringify({ comm: { g_tk: 5381, platform: "yqq", ct: 24, cv: 0 }, req: { module: "QQConnectLogin.LoginServer", method: "QQLogin", param: { code } } }),
      headers: { "User-Agent": UA2, Origin: "https://y.qq.com/", Referer: "https://y.qq.com/", "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(2e4)
    });
    const json = await exchange.json().catch(() => null);
    const data = json?.req?.data ?? {};
    const uin = String(data.musicid ?? data.str_musicid ?? "");
    const musickey = String(data.musickey ?? "");
    if (json?.code !== 0 || json?.req?.code !== 0 || !uin || !musickey) throw new QQError("QQ \u97F3\u4E50\u767B\u5F55\u5931\u8D25\uFF0C\u8BF7\u91CD\u65B0\u626B\u7801");
    sessions.delete(key);
    return {
      status: "success",
      cookie: {
        uin,
        qm_keyst: musickey,
        // Used to renew the key before it expires (qq/auth.ts, music.login.LoginServer/Login).
        ...Object.fromEntries(["openid", "unionid", "access_token", "refresh_token", "refresh_key", "encryptUin", "musickeyCreateTime", "keyExpiresIn"].map((name) => [name, String(data[name] ?? "")]).filter(([, value]) => value)),
        expired_at: String(data.expired_at ?? "")
      }
    };
  } catch (error) {
    sessions.delete(key);
    if (error instanceof QQError) throw error;
    throw new QQError("QQ \u767B\u5F55\u5931\u8D25\uFF0C\u8BF7\u91CD\u65B0\u626B\u7801");
  } finally {
    session2.busy = false;
  }
}

// ../cocomusic/src/server/music/qq/account.ts
var LIKED_DIR = 201;
function current() {
  const value = session.get("qq");
  if (!value?.cookie.uin || !value.cookie.qm_keyst) throw new QQError("\u8BF7\u5148\u767B\u5F55 QQ \u97F3\u4E50\u8D26\u53F7", 401);
  return { uin: value.cookie.uin, profile: value.profile };
}
async function fetchProfile2(uin) {
  const data = await qqRequest("userInfo.BaseUserInfoServer", "get_user_baseinfo_v2", { vec_uin: [uin] });
  const info = record2(record2(data.map_userinfo)[uin]);
  if (!text2(info.nick)) return null;
  return { id: uin, source: SOURCE2, nickname: text2(info.nick), avatar: https(info.headurl), vipType: num2(info.vipType ?? info.svip) ?? 0 };
}
async function created(uin) {
  const data = await qqRequest("music.musicasset.PlaylistBaseRead", "GetPlaylistByUin", { uin });
  return rows2(data.v_playlist).map((item) => ({
    id: text2(item.tid),
    dirId: Number(item.dirId),
    name: text2(item.dirName),
    cover: https(item.picUrl),
    trackCount: num2(item.songNum)
  }));
}
async function dirIdOf(uin, playlistId) {
  const list = await created(uin);
  const found = list.find((item) => item.id === playlistId);
  if (!found) throw new QQError("\u53EA\u80FD\u4FEE\u6539\u81EA\u5DF1\u521B\u5EFA\u7684\u6B4C\u5355", 403);
  return found.dirId;
}
var songIds = (keys) => keys.map((key) => Number(splitSongKey(key).id)).filter(Boolean);
var qqAccount = {
  async qrCreate() {
    const { key, image: image3 } = await qqQrStart();
    return { key, url: "", image: image3 };
  },
  async qrCheck(key) {
    const result = await qqQrPoll(key);
    if (result.status === "waiting") return { status: "waiting" };
    if (result.status === "scanned") return { status: "scanned" };
    if (result.status === "expired") return { status: "expired" };
    session.set("qq", result.cookie);
    const profile = await fetchProfile2(result.cookie.uin).catch(() => null);
    if (!profile) {
      session.clear("qq");
      throw new QQError("\u767B\u5F55\u72B6\u6001\u6821\u9A8C\u5931\u8D25\uFF0C\u8BF7\u91CD\u65B0\u626B\u7801");
    }
    session.setProfile("qq", profile);
    return { status: "success", profile };
  },
  async profile(verifiedOnly = false) {
    const state = await qqEnsureLogin();
    if (state === "none" || state === "expired" || verifiedOnly && state === "unknown") return null;
    const value = session.get("qq");
    if (!value) return null;
    try {
      const profile = await fetchProfile2(value.cookie.uin);
      if (!profile) return verifiedOnly ? null : value.profile ?? null;
      return session.setProfile("qq", profile, value.cookie) ? profile : null;
    } catch (error) {
      if (error instanceof QQError && error.status !== 401) return verifiedOnly ? null : value.profile ?? null;
      throw error;
    }
  },
  async detail() {
    const { uin, profile } = current();
    const base = profile ?? await fetchProfile2(uin) ?? { id: uin, source: SOURCE2, nickname: "QQ \u97F3\u4E50\u7528\u6237" };
    const playlists4 = await created(uin).catch(() => []);
    return { ...base, playlists: playlists4.length, url: `https://y.qq.com/n/ryqq/profile/like/song?uin=${uin}` };
  },
  async logout() {
    session.clear("qq");
  },
  async likedIds() {
    const { uin } = current();
    const data = await qqRequest("music.srfDissInfo.aiDissInfo", "uniform_get_Dissinfo", { disstid: 0, dirid: LIKED_DIR, userinfo: 0, tag: 0, orderlist: 1, song_begin: 0, song_num: 2e3, onlysonglist: 1, enc_host_uin: "" });
    void uin;
    return rows2(data.songlist).map((song) => `${text2(song.mid)}.${text2(song.id)}`).filter((id) => id !== ".");
  },
  async likeSong(id, like) {
    const { uin } = current();
    const songId = Number(splitSongKey(id).id);
    if (!songId) throw new QQError("\u6B4C\u66F2\u4FE1\u606F\u4E0D\u5B8C\u6574", 400);
    for (let attempt = 0; attempt < 2; attempt++) {
      if (current().uin !== uin) throw new QQError("QQ \u97F3\u4E50\u8D26\u53F7\u5DF2\u5207\u6362\uFF0C\u8BF7\u91CD\u65B0\u64CD\u4F5C", 409);
      try {
        const data = await qqRequest("music.musicasset.PlaylistDetailWrite", like ? "AddSonglist" : "DelSonglist", {
          dirId: LIKED_DIR,
          v_songInfo: [{ songType: 0, songId }]
        });
        if (data.retCode == null || Number(data.retCode) !== 0) throw new QQError("QQ \u97F3\u4E50\u672A\u786E\u8BA4\u6536\u85CF\u64CD\u4F5C", 502, num2(data.retCode));
        return;
      } catch (error) {
        if (!(error instanceof QQError) || error.code !== 80105) throw error;
        if (attempt === 0 && current().uin === uin && await qqRefreshLogin()) continue;
        throw new QQError("\u8BF7\u91CD\u65B0\u767B\u5F55 QQ \u97F3\u4E50\u4EE5\u66F4\u65B0\u6536\u85CF", 401, 80105);
      }
    }
  },
  async userPlaylists() {
    const { uin } = current();
    const [own, fav] = await Promise.all([
      created(uin),
      qqRequest("music.musicasset.PlaylistFavRead", "GetPlaylistFavInfo", { uin }).catch(() => ({}))
    ]);
    const mine = own.map((item) => ({
      id: item.id,
      source: SOURCE2,
      name: item.dirId === LIKED_DIR ? "\u6211\u559C\u6B22" : item.name,
      cover: item.cover,
      trackCount: item.trackCount,
      own: true,
      liked: item.dirId === LIKED_DIR,
      privacy: "public"
    }));
    mine.sort((a, b2) => Number(Boolean(b2.liked)) - Number(Boolean(a.liked)));
    const subscribed = rows2(fav.v_list).map((item) => ({ ...mapPlaylistBasic({ tid: item.tid, title: item.name, picurl: item.logo, song_cnt: item.songnum, creator: { nick: item.nickname } }), own: false }));
    return [...mine, ...subscribed];
  },
  async subscribePlaylist(id, subscribe) {
    const { uin } = current();
    await qqRequest("music.musicasset.PlaylistFavWrite", subscribe ? "FavPlaylist" : "CancelFavPlaylist", { uin, v_playlistId: [Number(id)] });
  },
  async createPlaylist(name) {
    current();
    const data = await qqRequest("music.musicasset.PlaylistBaseWrite", "AddPlaylist", { dirName: name });
    const result = record2(data.result);
    if (!text2(result.id ?? result.tid)) throw new QQError("\u521B\u5EFA\u6B4C\u5355\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
    return { id: text2(result.id ?? result.tid), source: SOURCE2, name, trackCount: 0, own: true, privacy: "public" };
  },
  async deletePlaylist(id) {
    const { uin } = current();
    await qqRequest("music.musicasset.PlaylistBaseWrite", "DelPlaylist", { dirId: await dirIdOf(uin, id) });
  },
  async renamePlaylist(id, name) {
    const { uin } = current();
    await qqRequest("music.musicasset.PlaylistBaseWrite", "ModifyPlaylist", { dirId: await dirIdOf(uin, id), dirName: name });
  },
  async editPlaylistTracks(playlistId, trackIds, op) {
    const { uin } = current();
    const ids = songIds(trackIds);
    if (!ids.length) throw new QQError("\u6B4C\u66F2\u4FE1\u606F\u4E0D\u5B8C\u6574", 400);
    const data = await qqRequest("music.musicasset.PlaylistDetailWrite", op === "del" ? "DelSonglist" : "AddSonglist", {
      dirId: await dirIdOf(uin, playlistId),
      v_songInfo: ids.map((songId) => ({ songType: 0, songId }))
    });
    if (Number(data.retCode ?? 0) !== 0) throw new QQError(op === "del" ? "\u79FB\u9664\u5931\u8D25" : "\u6DFB\u52A0\u5931\u8D25");
  }
};

// ../cocomusic/src/server/music/qq/catalog.ts
async function chartDetail(topId, offset, num_) {
  return qqRequest("musicToplist.ToplistInfoServer", "GetDetail", { topid: topId, offset, num: num_, period: "" });
}
async function charts2(limit) {
  const data = await qqRequest("musicToplist.ToplistInfoServer", "GetAll", {});
  const lists = rows2(data.group).flatMap((group) => rows2(group.toplist)).slice(0, limit);
  return Promise.all(lists.map(async (list) => {
    const id = text2(list.topId);
    const detail = await chartDetail(Number(id), 0, 3).catch(() => ({}));
    const tracks = rows2(detail.songInfoList).map(mapTrack2);
    const fallback = rows2(list.song).map((song, index) => ({ id: `${id}-${index}`, source: SOURCE2, title: text2(song.title), artist: text2(song.singerName) }));
    return {
      id,
      source: SOURCE2,
      name: text2(list.title),
      updateLabel: text2(list.updateTime) ? `${text2(list.updateTime)} \u66F4\u65B0` : void 0,
      cover: https(list.frontPicUrl ?? list.headPicUrl ?? list.mbFrontPicUrl),
      entries: (tracks.length ? tracks : fallback).slice(0, 3).map((track2, index) => ({ rank: index + 1, track: track2 }))
    };
  }));
}
async function desktopShelf() {
  if (!auth()) throw new QQError("\u8BF7\u5148\u767B\u5F55 QQ \u97F3\u4E50\u8D26\u53F7", 401);
  const feed = await qqRequest("music.recommend.RecommendFeed", "get_recommend_feed", {
    direction: 0,
    page: 1,
    v_cache: [],
    v_uniq: [],
    s_num: 0
  }, { desktopFeed: true });
  const shelves = rows2(feed.v_shelf).map((shelf) => rows2(shelf.v_niche).flatMap((niche) => rows2(niche.v_card)));
  return shelves.find((cards) => cards.some((card) => card.title === "\u6BCF\u65E530\u9996" || card.type === 700 && text2(card.id) === "99")) ?? [];
}
async function personalFm2() {
  if (!auth()) throw new QQError("\u8BF7\u5148\u767B\u5F55 QQ \u97F3\u4E50\u8D26\u53F7", 401);
  const radio = await qqRequest("music.radioProxy.MbTrackRadioSvr", "get_radio_track", { id: 99, firstplay: 0, num: 5 });
  return rows2(radio.tracks).map(mapTrack2).filter((track2) => validId(SOURCE2, "song", track2.id));
}
async function topCards() {
  const cards = await desktopShelf();
  const result = [];
  for (const card of cards) {
    const id = text2(card.id);
    const title = text2(card.title);
    if (!title) continue;
    const display = { title, cover: https(card.cover), subtitle: text2(card.subtitle) || void 0 };
    if (card.type === 500 && validId(SOURCE2, "playlist", id)) {
      result.push({ ...display, kind: "playlist", id });
    } else if (card.type === 900 && id === "20000") {
      result.push({ ...display, kind: "companion" });
    } else if (card.type === 700 && id === "99") {
      const tracks = await personalFm2().catch(() => []);
      if (tracks.length) result.push({ ...display, kind: "radio", tracks });
    }
  }
  return result;
}
async function dailySongs2() {
  const id = text2((await desktopShelf()).find((card) => card.title === "\u6BCF\u65E530\u9996")?.id);
  if (!validId(SOURCE2, "playlist", id)) throw new QQError("QQ \u97F3\u4E50\u672A\u8FD4\u56DE\u300C\u6BCF\u65E530\u9996\u300D\u6B4C\u5355");
  const { tracks } = await playlistDetail2(id, 0, 30);
  return { tracks: tracks.filter((track2) => validId(SOURCE2, "song", track2.id)) };
}
async function publicFeaturedSongs() {
  const songs = await qqRequest("newsong.NewSongServer", "get_new_song_info", { type: 5 });
  return rows2(songs.songlist).slice(0, 9).map(mapTrack2);
}
async function featuredSongs() {
  if (auth()) {
    const cards = await topCards();
    if (cards.length) return { recommendationCards: cards, tracks: [] };
  }
  return { tracks: await publicFeaturedSongs() };
}
async function featured2() {
  const [hot, square, recommendations, chartList] = await Promise.all([
    qqRequest("playlist.HotRecommendServer", "get_hot_recommend", { async: 1, cmd: 2 }).catch(() => ({})),
    qqRequest("music.playlist.PlayListCategory", "get_category_content", { caller: "0", category_id: 3317, size: 30, page: 0, use_page: 1 }),
    featuredSongs(),
    charts2(2)
  ]);
  const hotItems = rows2(hot.v_hot).map((item) => ({
    id: text2(item.content_id),
    source: SOURCE2,
    name: text2(item.title),
    cover: https(item.cover),
    playCount: num2(item.listen_num),
    creator: text2(item.username) || void 0,
    tag: "\u70ED\u95E8\u63A8\u8350"
  })).filter((item) => item.id && item.name);
  const officialPool = rows2(record2(square.content).v_item).map((item) => mapPlaylistBasic(item, "\u5B98\u65B9\u6B4C\u5355"));
  return {
    playlists: sampleUnique([], [...hotItems, ...officialPool], 12),
    ...recommendations,
    charts: chartList
  };
}
async function newReleases2() {
  const [songs, albums] = await Promise.all([
    qqRequest("newsong.NewSongServer", "get_new_song_info", { type: 5 }),
    qqRequest("newalbum.NewAlbumServer", "get_new_album_info", { area: 1, start: 0, sin: 0, num: 12 })
  ]);
  return { tracks: rows2(songs.songlist).slice(0, 9).map(mapTrack2), albums: rows2(albums.albums).map(mapAlbum2) };
}
async function topArtists2(limit) {
  const data = await qqRequest("Music.SingerListServer", "get_singer_list", { area: -100, sex: -100, genre: -100, index: -100, sin: 0, cur_page: 1 });
  return rows2(data.singerlist).slice(0, limit).map(mapArtist2);
}
var categoryIds = null;
async function categories2() {
  const data = await qqRequest("music.playlist.PlaylistSquare", "GetAllTag", { qq: "" });
  categoryIds = /* @__PURE__ */ new Map();
  return rows2(data.v_group).map((group) => {
    const options = rows2(group.v_item).filter((item) => text2(item.name) && text2(item.name) !== "AI\u6B4C\u5355");
    for (const item of options) categoryIds.set(text2(item.name), Number(item.id));
    return { id: text2(group.group_id), label: text2(group.group_name), options: options.map((item) => text2(item.name)) };
  }).filter((group) => group.options.length);
}
async function playlists2({ category, order, cursor, limit }) {
  if (category && !categoryIds) await categories2().catch(() => void 0);
  const id = category && categoryIds?.get(category) || 3317;
  const offset = Number(cursor) || 0;
  const page = Math.floor(offset / limit);
  const data = await qqRequest("music.playlist.PlayListCategory", "get_category_content", {
    caller: "0",
    category_id: order === "quality" && !category ? 3317 : id,
    size: limit,
    page,
    use_page: 1
  });
  const content = record2(data.content);
  const items = rows2(content.v_item).map((item) => mapPlaylistBasic(item, category || void 0));
  const total = num2(content.total_cnt) ?? offset + items.length;
  const hasMore = items.length > 0 && offset + items.length < total;
  return { items, total, hasMore, cursor: hasMore ? String(offset + items.length) : void 0 };
}
var isChartId = (id) => Number(id) > 0 && Number(id) < 1e3;
async function playlistDetail2(id, offset, limit) {
  if (isChartId(id)) {
    const data2 = await chartDetail(Number(id), offset, limit);
    const info = record2(data2.data);
    const tracks2 = rows2(data2.songInfoList).map(mapTrack2);
    const total2 = num2(info.totalNum) ?? tracks2.length;
    return {
      info: {
        kind: "playlist",
        id,
        source: SOURCE2,
        name: text2(info.title),
        cover: https(info.frontPicUrl ?? info.headPicUrl),
        description: text2(info.intro).replace(/<br\s*\/?>/g, "\n") || void 0,
        owner: { name: "QQ \u97F3\u4E50" },
        trackCount: total2,
        playCount: num2(info.listenNum),
        updatedAt: Date.parse(text2(info.updateTime)) || void 0
      },
      tracks: tracks2,
      offset,
      hasMore: offset + tracks2.length < total2
    };
  }
  const data = await qqRequest("music.srfDissInfo.aiDissInfo", "uniform_get_Dissinfo", {
    disstid: Number(id),
    userinfo: 1,
    tag: 1,
    orderlist: 1,
    song_begin: offset,
    song_num: limit,
    onlysonglist: 0,
    enc_host_uin: ""
  });
  const dir = record2(data.dirinfo);
  if (!text2(dir.id) && !text2(dir.title)) throw new QQError("\u6B4C\u5355\u4E0D\u5B58\u5728\u6216\u672A\u516C\u5F00", 404);
  const tracks = rows2(data.songlist).map(mapTrack2);
  const total = num2(data.total_song_num ?? dir.songnum) ?? tracks.length;
  const creator = record2(dir.creator);
  return {
    info: {
      kind: "playlist",
      id,
      source: SOURCE2,
      name: text2(dir.title),
      cover: https(dir.picurl),
      description: text2(dir.desc).replace(/<br\s*\/?>/g, "\n") || void 0,
      owner: text2(dir.host_nick ?? creator.nick) ? { name: text2(dir.host_nick ?? creator.nick), avatar: https(dir.headurl ?? creator.headurl) } : void 0,
      tags: rows2(dir.tag).map((tag) => text2(tag.name)).filter(Boolean),
      trackCount: total,
      playCount: num2(dir.listennum),
      subscribedCount: num2(dir.ordernum),
      createdAt: num2(dir.ctime) ? Number(dir.ctime) * 1e3 : void 0,
      updatedAt: num2(dir.mtime) ? Number(dir.mtime) * 1e3 : void 0
    },
    tracks,
    offset,
    hasMore: offset + tracks.length < total
  };
}
async function albumDetail2(mid) {
  const parsed = await qqBatch({
    info: { module: "music.musichallAlbum.AlbumInfoServer", method: "GetAlbumDetail", param: { albumMid: mid } },
    songs: { module: "music.musichallAlbum.AlbumSongList", method: "GetAlbumSongList", param: { albumMid: mid, begin: 0, num: 200, order: 2 } }
  });
  const info = record2(record2(parsed.info).data);
  const basic = record2(info.basicInfo);
  if (!text2(basic.albumName)) throw new QQError("\u4E13\u8F91\u4E0D\u5B58\u5728\u6216\u5DF2\u4E0B\u67B6", 404);
  const songsData = record2(record2(parsed.songs).data);
  const tracks = rows2(songsData.songList).map(mapTrack2);
  const singers = rows2(record2(info.singer).singerList);
  return {
    info: {
      kind: "album",
      id: mid,
      source: SOURCE2,
      name: text2(basic.albumName),
      cover: albumCover(mid, 800),
      description: text2(basic.desc).trim() || void 0,
      owner: singers.length ? { name: singers.map((item) => text2(item.name)).join(" / "), avatar: singerAvatar(singers[0].mid, 150) } : void 0,
      tags: [text2(basic.albumType), text2(basic.genre)].filter(Boolean),
      trackCount: num2(songsData.totalNum) ?? tracks.length,
      createdAt: Date.parse(text2(basic.publishDate)) || void 0,
      company: text2(record2(info.company).name) || void 0
    },
    tracks,
    offset: 0,
    hasMore: false
  };
}
async function artistInfo2(mid) {
  const parsed = await qqBatch({
    detail: { module: "music.musichallSinger.SingerInfoInter", method: "GetSingerDetail", param: { singer_mids: [mid], pic: 1, group_singer: 1, wiki_singer: 1, ex_singer: 1 } },
    songs: { module: "music.musichallSong.SongListInter", method: "GetSingerSongList", param: { singerMid: mid, begin: 0, num: 1, order: 1 } },
    albums: { module: "music.musichallAlbum.AlbumListServer", method: "GetAlbumList", param: { singerMid: mid, begin: 0, num: 1, order: 0 } }
  });
  const singer = rows2(record2(record2(parsed.detail).data).singer_list)[0];
  if (!singer) throw new QQError("\u6B4C\u624B\u4E0D\u5B58\u5728", 404);
  const basic = record2(singer.basic_info);
  const pic = record2(singer.pic);
  const ex = record2(singer.ex_info);
  return {
    id: mid,
    source: SOURCE2,
    name: text2(basic.name),
    avatar: https(pic.pic)?.replace(/\.webp$/, ".jpg") ?? singerAvatar(mid, 500),
    cover: https(pic.big_black ?? pic.big_white),
    alias: [text2(ex.foreign_name), text2(ex.english_name)].filter(Boolean),
    identity: text2(ex.identity) || void 0,
    description: text2(ex.desc).trim() || void 0,
    songCount: num2(record2(record2(parsed.songs).data).totalNum),
    albumCount: num2(record2(record2(parsed.albums).data).total)
  };
}
async function artistSongs2(mid, offset, limit) {
  const data = await qqRequest("music.musichallSong.SongListInter", "GetSingerSongList", { singerMid: mid, begin: offset, num: limit, order: 1 });
  const items = rows2(data.songList).map(mapTrack2);
  const total = num2(data.totalNum) ?? offset + items.length;
  return { items, total, hasMore: items.length > 0 && offset + items.length < total };
}
async function artistAlbums2(mid, offset, limit) {
  const data = await qqRequest("music.musichallAlbum.AlbumListServer", "GetAlbumList", { singerMid: mid, begin: offset, num: limit, order: 0 });
  const items = rows2(data.albumList).map(mapAlbum2);
  const total = num2(data.total) ?? offset + items.length;
  return { items, total, hasMore: items.length > 0 && offset + items.length < total };
}
var SEARCH_TYPES = { song: 0, artist: 1, album: 2, playlist: 3 };
async function smartbox(keyword) {
  const url = `https://c6.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg?_=${Date.now()}&format=json&inCharset=utf-8&outCharset=utf-8&notice=0&platform=yqq.json&needNewCode=1&uin=0&g_tk=5381&is_xml=0&key=${encodeURIComponent(keyword)}`;
  return record2((await qqLegacy(url)).data);
}
async function search2(keyword, type, offset, limit) {
  const size = Math.min(limit, 30);
  const page = Math.floor(offset / size) + 1;
  const data = await qqRequest("music.search.SearchCgiService", "DoSearchForQQMusicDesktop", {
    grp: 1,
    num_per_page: size,
    page_num: page,
    query: keyword,
    search_type: SEARCH_TYPES[type],
    searchid: String(Date.now())
  }).catch(() => ({}));
  const body = record2(data.body);
  const meta = record2(data.meta);
  const more = Number(meta.nextpage) > 0;
  const result = (items, fallbackTotal = 0) => {
    const total = Math.max(num2(meta.sum) ?? 0, fallbackTotal, offset + items.length);
    return { items, total, hasMore: items.length > 0 && (more || offset + items.length < (num2(meta.sum) ?? 0)) };
  };
  if (type === "playlist") {
    const list2 = rows2(record2(body.songlist).list).map((item) => mapPlaylistBasic(item));
    if (list2.length || offset > 0) return { type, ...result(list2) };
    const legacy = record2((await qqLegacy(`https://c.y.qq.com/soso/fcgi-bin/client_music_search_songlist?remoteplace=txt.yqq.playlist&searchid=${Date.now()}&page_no=${page - 1}&num_per_page=${size}&query=${encodeURIComponent(keyword)}&g_tk=5381&format=json&inCharset=utf8&outCharset=utf-8&notice=0&platform=yqq.json&needNewCode=0`)).data);
    const items = rows2(legacy.list).map((item) => ({ ...mapPlaylistBasic(item), cover: https(item.imgurl), creator: text2(record2(item.creator).name) || void 0 }));
    const total = num2(legacy.display_num ?? legacy.sum) ?? items.length;
    return { type, items, total, hasMore: offset + items.length < total };
  }
  if (type === "artist") {
    const list2 = rows2(record2(body.singer).list).map(mapArtist2);
    if (list2.length || offset > 0) return { type, ...result(list2) };
    const box2 = await smartbox(keyword);
    return { type, items: rows2(record2(box2.singer).itemlist).map((item) => ({ ...mapArtist2({ ...item, singer_mid: item.mid, singer_name: item.name, singer_pic: item.pic }) })), total: num2(record2(box2.singer).count) ?? 0, hasMore: false };
  }
  if (type === "album") {
    const list2 = rows2(record2(body.album).list).map((item) => mapAlbum2({ ...item, albumMid: item.albumMID, albumName: item.albumName, singerName: item.singerName, publishDate: item.publicTime, totalNum: item.song_count }));
    if (list2.length || offset > 0) return { type, ...result(list2) };
    const box2 = await smartbox(keyword);
    return { type, items: rows2(record2(box2.album).itemlist).map((item) => mapAlbum2({ albumMid: item.mid, albumName: item.name, singerName: item.singer })), total: num2(record2(box2.album).count) ?? 0, hasMore: false };
  }
  const list = rows2(record2(body.song).list).map(mapTrack2);
  if (list.length || offset > 0) return { type: "song", ...result(list) };
  const box = await smartbox(keyword);
  const ids = rows2(record2(box.song).itemlist).map((item) => Number(item.id)).filter(Boolean);
  const tracks = ids.length ? await songsById(ids) : [];
  return { type: "song", items: tracks, total: tracks.length, hasMore: false };
}
async function songsById(ids) {
  const data = await qqRequest("music.trackInfo.UniformRuleCtrl", "CgiGetTrackInfo", { ids, types: ids.map(() => 0) });
  return rows2(data.tracks).map(mapTrack2);
}
async function bestMatch2(keyword) {
  const box = await smartbox(keyword).catch(() => ({}));
  const singer = rows2(record2(box.singer).itemlist)[0];
  const album = rows2(record2(box.album).itemlist)[0];
  const close = (name) => name && (name === keyword || keyword.includes(name) || name.includes(keyword));
  return {
    artist: singer && close(text2(singer.name)) ? mapArtist2({ singer_mid: singer.mid, singer_name: singer.name, singer_pic: singer.pic }) : void 0,
    album: album && close(text2(album.name)) ? mapAlbum2({ albumMid: album.mid, albumName: album.name, singerName: album.singer }) : void 0
  };
}
async function suggest2(keyword) {
  const box = await smartbox(keyword);
  const songIds2 = rows2(record2(box.song).itemlist).slice(0, 4).map((item) => Number(item.id)).filter(Boolean);
  const songs = songIds2.length ? await songsById(songIds2).catch(() => []) : [];
  return {
    keywords: [...new Set(rows2(record2(box.song).itemlist).map((item) => `${text2(item.name)} ${text2(item.singer)}`.trim()))].slice(0, 6),
    songs,
    artists: rows2(record2(box.singer).itemlist).slice(0, 3).map((item) => mapArtist2({ singer_mid: item.mid, singer_name: item.name, singer_pic: item.pic })),
    albums: rows2(record2(box.album).itemlist).slice(0, 3).map((item) => mapAlbum2({ albumMid: item.mid, albumName: item.name, singerName: item.singer })),
    playlists: []
  };
}
async function searchDiscovery2() {
  const data = await qqRequest("tencent_musicsoso_hotkey.HotkeyService", "GetHotkeyForQQMusicPC", { search_id: "", uin: 0 });
  return {
    hot: rows2(data.vec_hotkey).slice(0, 20).map((item) => ({
      keyword: text2(item.query ?? item.title),
      score: num2(item.score),
      note: text2(item.description) || void 0
    })).filter((item) => item.keyword)
  };
}

// ../cocomusic/src/server/music/qq/playback.ts
var import_node_crypto7 = require("node:crypto");
var FILES = [
  { level: "lossless", prefix: "F000", ext: "flac", size: "size_flac" },
  { level: "exhigh", prefix: "M800", ext: "mp3", size: "size_320mp3" },
  { level: "higher", prefix: "M500", ext: "mp3", size: "size_128mp3" },
  { level: "standard", prefix: "C400", ext: "m4a", size: "size_96aac" }
];
var ORDER = ["hires", "lossless", "exhigh", "higher", "standard"];
var GUID = (0, import_node_crypto7.createHash)("md5").update(session.deviceId()).digest("hex");
async function trackInfo(mid) {
  const data = await qqRequest("music.trackInfo.UniformRuleCtrl", "CgiGetTrackInfo", { mids: [mid], types: [0] });
  if (!Array.isArray(data.tracks)) throw new QQError("QQ \u97F3\u4E50\u672A\u8FD4\u56DE\u6B4C\u66F2\u4FE1\u606F");
  const track2 = rows2(data.tracks)[0];
  if (!track2) throw new PlaybackUnavailableError("\u6B4C\u66F2\u4E0D\u5B58\u5728\u6216\u5DF2\u4E0B\u67B6", 404);
  return track2;
}
async function vkey(mid, filename) {
  const login = auth();
  const data = await qqRequest("music.vkey.GetVkey", "UrlGetVkey", {
    guid: GUID,
    songmid: [mid],
    songtype: [0],
    uin: login?.uin ?? "0",
    loginflag: 1,
    platform: "20",
    filename: [filename]
  });
  const info = rows2(data.midurlinfo)[0];
  if (!info || typeof info.purl !== "string") throw new QQError("QQ \u97F3\u4E50\u672A\u8FD4\u56DE\u64AD\u653E\u6388\u6743\u7ED3\u679C");
  const purl = text2(info.purl);
  if (!purl) return "";
  const hosts = Array.isArray(data.sip) ? data.sip.map(text2) : [];
  const host = hosts.find((item) => item.startsWith("https://")) ?? (hosts[0] ? hosts[0].replace(/^http:\/\//, "https://") : "https://isure.stream.qqmusic.qq.com/");
  return host + purl;
}
async function songSource2(key, quality = "exhigh") {
  const source = await resolveSource(key, quality);
  if (source.trial && auth() && await qqEnsureLogin() === "renewed") return resolveSource(key, quality);
  return source;
}
async function resolveSource(key, quality) {
  const { mid } = splitSongKey(key);
  const track2 = await trackInfo(mid);
  const file = record2(track2.file);
  const mediaMid = text2(file.media_mid) || mid;
  const durationSec = num2(track2.interval) ?? 0;
  const tryBegin = num2(file.try_begin);
  const tryEnd = num2(file.try_end);
  const tryClip = tryBegin !== void 0 && tryEnd && tryEnd > tryBegin ? { start: Math.round(tryBegin / 1e3), end: Math.round(tryEnd / 1e3) } : void 0;
  const chorus = tryClip && tryClip.start >= 5 && tryClip.end - tryClip.start >= 8 && (durationSec <= 0 || tryClip.end - tryClip.start <= durationSec * 0.75) ? tryClip : void 0;
  const start = Math.max(0, ORDER.indexOf(quality === "hires" ? "lossless" : quality));
  const candidates = FILES.filter((item) => ORDER.indexOf(item.level) >= start && Number(file[item.size]) > 0);
  let requestError;
  const getKey = async (filename) => {
    try {
      return await vkey(mid, filename);
    } catch (error) {
      if (error instanceof QQError && error.status === 401) throw error;
      requestError = error;
      return "";
    }
  };
  for (const candidate of candidates) {
    const url = await getKey(`${candidate.prefix}${mediaMid}.${candidate.ext}`);
    if (url) {
      const bytes = Number(file[candidate.size]) || 0;
      const bitrate = bytes > 0 && durationSec > 0 ? Math.round(bytes * 8 / durationSec) : void 0;
      return { id: key, url, level: candidate.level, ...bitrate ? { bitrate } : {}, ...chorus ? { chorus } : {} };
    }
  }
  if (Number(file.size_try) > 0 || tryEnd && tryBegin !== void 0 && tryEnd > tryBegin) {
    const url = await getKey(`RS02${mediaMid}.mp3`);
    if (url) {
      return {
        id: key,
        url,
        level: "standard",
        trial: tryClip ?? { start: 0, end: 30 }
      };
    }
  }
  if (requestError) throw requestError;
  throw new PlaybackUnavailableError(Number(record2(track2.pay).pay_play) === 1 ? "\u8BE5\u6B4C\u66F2\u9700\u8981 QQ \u97F3\u4E50\u4F1A\u5458\u6216\u8D2D\u4E70\u540E\u64AD\u653E" : "\u8BE5\u6B4C\u66F2\u6682\u65E0\u7248\u6743\uFF0C\u65E0\u6CD5\u64AD\u653E", 404);
}
var decode = (value) => {
  const raw = text2(value);
  if (!raw) return "";
  try {
    const decoded = Buffer.from(raw, "base64").toString("utf8");
    return /\[\d{1,3}:\d{1,2}|\[(ti|ar|al|by|offset):/.test(decoded) ? decoded : raw;
  } catch {
    return raw;
  }
};
async function lyrics2(key) {
  const { mid, id } = splitSongKey(key);
  const songId = id ? Number(id) : Number((await trackInfo(mid)).id);
  const data = await qqRequest("music.musichallSong.PlayLyricInfo", "GetPlayLyricInfo", { crypt: 0, roma: 0, songID: songId, trans: 1, type: 0 });
  const original = decode(data.lyric);
  if (!original.trim()) return { lines: [], synced: false, instrumental: /纯音乐/.test(text2(data.songName)) };
  return buildLyrics(original, decode(data.trans).replace(/\/\//g, ""));
}
async function songStats2(key) {
  const { mid, id } = splitSongKey(key);
  const songId = id ? Number(id) : Number((await trackInfo(mid)).id);
  const [fans, thread] = await Promise.allSettled([
    qqRequest("music.musicasset.SongFavRead", "GetSongFansNumberById", { v_songId: [songId] }),
    comments2(`${mid}.${songId}`, "latest", void 0, 1)
  ]);
  return {
    likeCount: fans.status === "fulfilled" ? num2(record2(fans.value.m_numbers)[String(songId)]) : void 0,
    commentCount: thread.status === "fulfilled" ? thread.value.total : void 0
  };
}

// ../cocomusic/src/server/music/qq/comments.ts
var BIZ_TYPES = { song: 1, album: 2, playlist: 3 };
var albumIds = /* @__PURE__ */ new Map();
async function albumId(mid) {
  const known = albumIds.get(mid);
  if (known) return known;
  const data = await qqRequest("music.musichallAlbum.AlbumInfoServer", "GetAlbumDetail", { albumMid: mid });
  const id = text2(record2(data.basicInfo).albumID);
  if (!id || id === "0") throw new QQError("\u4E13\u8F91\u4E0D\u5B58\u5728\u6216\u5DF2\u4E0B\u67B6", 404);
  if (albumIds.size > 200) albumIds.delete(albumIds.keys().next().value);
  albumIds.set(mid, id);
  return id;
}
async function bizId(target, id) {
  if (target === "playlist") return id;
  if (target === "album") return albumId(id);
  const { mid, id: songId } = splitSongKey(id);
  return songId ?? text2((await trackInfo(mid)).id);
}
var stripEmoji = (value) => text2(value).replace(/\[em\]e\d+\[\/em\]/g, "");
function mapComment2(item) {
  const replied = rows2(item.RepliedComments)[0];
  return {
    id: text2(item.CmId ?? item.SeqNo),
    content: stripEmoji(item.Content),
    time: (num2(item.PubTime) ?? 0) * 1e3,
    likedCount: num2(item.PraiseNum) ?? 0,
    replyCount: num2(item.ReplyCnt) || void 0,
    location: text2(item.Location) || void 0,
    user: { id: text2(item.EncryptUin), nickname: text2(item.Nick) || "QQ \u97F3\u4E50\u7528\u6237", avatar: https(item.Avatar), vip: Boolean(item.VipIcon) },
    replyTo: text2(replied?.Content) ? { nickname: text2(replied.Nick) || "QQ \u97F3\u4E50\u7528\u6237", content: stripEmoji(replied.Content) } : void 0,
    liked: Number(item.IsPraised) === 1,
    mine: Number(item.IsSelf) === 1
  };
}
async function comments2(key, sort, cursor, limit, target = "song") {
  const biz = { BizType: BIZ_TYPES[target], BizId: await bizId(target, key) };
  const [pageText, lastSeq = ""] = (cursor ?? "").split(/:(.*)/s);
  const pageNum = Math.max(0, Number(pageText) || 0);
  const hot = sort === "hot";
  const data = await qqRequest("music.globalComment.CommentRead", hot ? "GetHotCommentList" : "GetNewCommentList", hot ? { ...biz, LastCommentSeqNo: lastSeq, PageSize: limit, PageNum: pageNum, HotType: 1, WithAirborne: 0, PicEnable: 1 } : { ...biz, LastCommentSeqNo: lastSeq, PageSize: limit, PageNum: pageNum, FromCommentId: "", WithHot: 0, PicEnable: 1 });
  const list = record2(data.CommentList);
  const raw = rows2(list.Comments);
  const items = raw.map(mapComment2);
  const hasMore = Boolean(Number(list.HasMore)) && items.length > 0;
  return {
    items,
    total: num2(list.Total) ?? items.length,
    hasMore,
    cursor: hasMore ? `${pageNum + 1}:${text2(raw[raw.length - 1]?.SeqNo)}` : void 0
  };
}
async function commentReplies2(_target, _id, commentId, _floor, cursor, limit) {
  const [pageText, lastSeq = ""] = (cursor ?? "").split(/:(.*)/s);
  const pageNum = Math.max(0, Number(pageText) || 0);
  const data = await qqRequest("music.globalComment.CommentRead", "GetReplyCommentList", {
    RootCmId: commentId,
    LastCommentSeqNo: lastSeq,
    PageSize: limit,
    LastRankScore: pageNum ? "0" : "",
    RankType: 1,
    PicEnable: 1,
    PageNum: pageNum
  });
  const list = record2(data.CommentList);
  const raw = rows2(list.Comments);
  const items = raw.map(mapComment2);
  const total = num2(list.Total) ?? items.length;
  const hasMore = Boolean(Number(list.HasMore)) && items.length > 0 && (pageNum + 1) * limit < total;
  return { items, total, hasMore, cursor: hasMore ? `${pageNum + 1}:${text2(raw[raw.length - 1]?.SeqNo)}` : void 0 };
}
async function write(method, param) {
  if (!auth()) throw new QQError("\u8BF7\u5148\u767B\u5F55 QQ \u97F3\u4E50\u8D26\u53F7", 401);
  const send2 = () => qqRequest("music.globalComment.CommentWriteServer", method, param);
  let data;
  try {
    data = await send2();
  } catch (error) {
    if (!(error instanceof QQError) || error.status !== 401 || await qqEnsureLogin() !== "renewed") throw error;
    data = await send2();
  }
  const sub = num2(data.SubCode) ?? 0;
  if (sub !== 0) throw new QQError(text2(data.Msg) || `QQ \u97F3\u4E50\u8BC4\u8BBA\u64CD\u4F5C\u5931\u8D25\uFF08${sub}\uFF09`, 400, sub);
  return data;
}
var commentActions2 = {
  async post(target, id, content, replyTo) {
    const data = await write("AddComment", {
      Content: content,
      BizType: BIZ_TYPES[target],
      BizId: await bizId(target, id),
      ...replyTo ? { RepliedCmId: replyTo } : {}
    });
    const comment = record2(data.Comment);
    return text2(comment.CmId) ? { ...mapComment2(comment), mine: true } : void 0;
  },
  async remove(_target, _id, commentId) {
    await write("DelComment", { CommentId: commentId });
  }
};

// ../cocomusic/src/server/music/qq/provider.ts
var qqProvider = {
  source: SOURCE2,
  songSource: songSource2,
  lyrics: lyrics2,
  songStats: songStats2,
  comments: comments2,
  commentReplies: commentReplies2,
  commentActions: commentActions2,
  featured: featured2,
  personalFm: personalFm2,
  dailySongs: dailySongs2,
  newReleases: newReleases2,
  artists: topArtists2,
  charts: charts2,
  categories: categories2,
  playlists: playlists2,
  playlistDetail: playlistDetail2,
  albumDetail: albumDetail2,
  search: search2,
  bestMatch: bestMatch2,
  suggest: suggest2,
  searchDiscovery: searchDiscovery2,
  artistInfo: artistInfo2,
  artistSongs: artistSongs2,
  artistAlbums: artistAlbums2,
  account: qqAccount
};

// ../cocomusic/src/server/music/kugou/account.ts
var import_node_crypto10 = require("node:crypto");

// ../cocomusic/src/server/music/kugou/client.ts
var import_node_crypto9 = require("node:crypto");

// ../cocomusic/src/server/music/kugou/config.ts
var KUGOU_CONFIG = {
  kugou: { appid: 1005, clientver: 12569, salt: "OIlwieks28dk2k092lksi2UIkp", streamSalt: "57ae12eb6890223e355ccfcb74edf70d", pid: 2, pageId: 151369488, parentPage: "463467626,350369493,788954147" },
  "kugou-lite": { appid: 3116, clientver: 11440, salt: "LnT6xpN3khm36zse0QzvmgTZ3waWdRSA", streamSalt: "185672dd44712f60bb1736df5a377e82", pid: 411, pageId: 967177915, parentPage: "356753938,823673182,967485191" }
};
var LITE_PUBLIC_KEY = "-----BEGIN PUBLIC KEY-----\nMIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDECi0Np2UR87scwrvTr72L6oO01rBbbBPriSDFPxr3Z5syug0O24QyQO8bg27+0+4kBzTBTBOZ/WWU0WryL1JSXRTXLgFVxtzIY41Pe7lPOgsfTCn5kZcvKhYKJesKnnJDNr5/abvTGf+rHG3YRwsCHcQ08/q6ifSioBszvb3QiwIDAQAB\n-----END PUBLIC KEY-----";

// ../cocomusic/src/server/music/kugou/verification.ts
function kugouVerificationUrl(event, requestPath) {
  if (!event || !/^[a-z]{2}_[a-z]{2}_event_[a-f0-9]{32}$/i.test(event)) return void 0;
  const callback = `https://gateway.kugou.com${new URL(requestPath, "https://gateway.kugou.com").pathname}`;
  return `https://h5.kugou.com/apps/verify/dist/#/index/${event}/${encodeURIComponent(callback)}`;
}

// ../cocomusic/src/server/music/kugou/device.ts
var import_node_crypto8 = require("node:crypto");
var import_node_os2 = __toESM(require("node:os"));

// ../cocomusic/src/server/local/store.ts
var import_node_fs = require("node:fs");
var import_node_os = __toESM(require("node:os"));
var import_node_path = __toESM(require("node:path"));
var dataDir = () => process.env.COCO_DATA_DIR || import_node_path.default.join(import_node_os.default.homedir(), ".cocomusic");
function jsonStore(name, initial, migrate = (value) => value) {
  const file = () => import_node_path.default.join(dataDir(), name);
  let cache = null;
  let pending = Promise.resolve();
  const read = () => {
    if (cache !== null) return cache;
    for (const candidate of [file(), `${file()}.bak`]) {
      try {
        cache = migrate(JSON.parse((0, import_node_fs.readFileSync)(candidate, "utf8")));
        return cache;
      } catch {
      }
    }
    cache = initial();
    return cache;
  };
  const write2 = (value) => {
    const previous2 = read();
    (0, import_node_fs.mkdirSync)(dataDir(), { recursive: true });
    const temp = `${file()}.tmp`;
    (0, import_node_fs.writeFileSync)(temp, JSON.stringify(value), { mode: 384 });
    const backup = `${file()}.bak.tmp`;
    (0, import_node_fs.writeFileSync)(backup, JSON.stringify(previous2), { mode: 384 });
    (0, import_node_fs.renameSync)(backup, `${file()}.bak`);
    (0, import_node_fs.renameSync)(temp, file());
    cache = value;
  };
  return {
    read,
    write: write2,
    /** Serialize async read/modify/write operations; a failed operation never blocks the queue. */
    transaction(change) {
      const next = pending.then(async () => {
        const { value, result } = await change(read());
        write2(value);
        return result;
      });
      pending = next.catch(() => void 0);
      return next;
    }
  };
}

// ../cocomusic/src/server/music/kugou/device.ts
var md5 = (value) => (0, import_node_crypto8.createHash)("md5").update(value).digest("hex");
var conceptMid = (guid) => BigInt(`0x${md5(guid)}`).toString(10);
function deviceCoordinator(deps) {
  let running;
  const current2 = () => {
    const previous2 = deps.read();
    if (previous2?.guid && previous2.mid) return previous2;
    const guid = md5(`${deps.installationId()}:kugou-lite`);
    const value = { guid, mid: conceptMid(guid) };
    deps.save(value);
    return value;
  };
  const ensure = () => {
    const value = current2();
    if (value.dfid && value.dfid !== "-") return Promise.resolve();
    if (running) return running;
    running = (async () => {
      const dfid = await deps.register(value);
      if (!dfid || dfid === "-") throw new Error("\u9177\u72D7\u8BBE\u5907\u6CE8\u518C\u672A\u8FD4\u56DE\u6709\u6548\u7684\u8BBE\u5907\u4FE1\u606F");
      deps.save({ ...value, dfid, registeredAt: Date.now() });
    })().finally(() => {
      running = void 0;
    });
    return running;
  };
  return { current: current2, ensure };
}
async function registerDevice(identity, send2) {
  const aes = (0, import_node_crypto8.randomBytes)(6).toString("hex").slice(0, 6);
  const digest = md5(aes);
  const cipher = (0, import_node_crypto8.createCipheriv)("aes-128-cbc", digest.slice(0, 16), digest.slice(16));
  const payload = {
    availableRamSize: import_node_os2.default.freemem(),
    availableRomSize: 0,
    availableSDSize: 0,
    basebandVer: "",
    batteryLevel: 0,
    batteryStatus: 0,
    brand: "unknown",
    buildSerial: "unknown",
    device: import_node_os2.default.machine(),
    imei: identity.guid,
    imsi: "",
    manufacturer: "unknown",
    uuid: identity.guid,
    accelerometer: false,
    accelerometerValue: "",
    gravity: false,
    gravityValue: "",
    gyroscope: false,
    gyroscopeValue: "",
    light: false,
    lightValue: "",
    magnetic: false,
    magneticValue: "",
    orientation: false,
    orientationValue: "",
    temperature: false,
    temperatureValue: ""
  };
  const data = Buffer.concat([cipher.update(JSON.stringify(payload)), cipher.final()]).toString("base64");
  const p = (0, import_node_crypto8.publicEncrypt)({ key: LITE_PUBLIC_KEY, padding: import_node_crypto8.constants.RSA_PKCS1_PADDING }, Buffer.from(JSON.stringify({ aes, uid: 0, token: "" }))).toString("hex");
  const bytes = await send2({ base: "https://userservice.kugou.com", path: "/risk/v3/r_register_dev", method: "POST", params: { part: 1, platid: 1, p }, data, binary: true, anonymous: true });
  const decipher = (0, import_node_crypto8.createDecipheriv)("aes-128-cbc", digest.slice(0, 16), digest.slice(16));
  let result;
  try {
    result = JSON.parse(Buffer.concat([decipher.update(bytes), decipher.final()]).toString("utf8"));
  } catch {
    throw new Error("\u9177\u72D7\u8BBE\u5907\u6CE8\u518C\u54CD\u5E94\u65E0\u6CD5\u89E3\u6790");
  }
  if (Number(result.status) !== 1 || !result.data?.dfid) throw new Error(result.error_msg || "\u9177\u72D7\u8BBE\u5907\u6CE8\u518C\u5931\u8D25");
  return result.data.dfid;
}
var store2 = jsonStore("kugou-device.json", () => null);
var sendRegistration;
var coordinator = deviceCoordinator({ read: store2.read, save: store2.write, installationId: session.deviceId, register: (identity) => registerDevice(identity, sendRegistration) });
var conceptDevice = coordinator.current;
function ensureConceptDevice(send2) {
  sendRegistration = send2;
  return coordinator.ensure();
}

// ../cocomusic/src/server/music/kugou/client.ts
var WEB_SALT = "NVPh5oo715z5DIWAeQlhMDsWXXQV4hwt";
var UA3 = "Android15-1070-11083-46-0-DiscoveryDRADProtocol-wifi";
var TIMEOUT_MS3 = 12e3;
var md52 = (value) => (0, import_node_crypto9.createHash)("md5").update(value).digest("hex");
var KugouError = class extends CatalogError {
  constructor(message, status = 502, code, verificationUrl) {
    super(message, status);
    this.code = code;
    this.verificationUrl = verificationUrl;
  }
  code;
  verificationUrl;
};
var serialize = (value) => typeof value === "object" && value !== null ? JSON.stringify(value) : String(value);
function createKugouClient(source = "kugou") {
  const config = KUGOU_CONFIG[source];
  const APPID2 = config.appid;
  const CLIENTVER = config.clientver;
  const ANDROID_SALT = config.salt;
  function androidSign2(params, body = "") {
    return md52(ANDROID_SALT + Object.keys(params).sort().map((key) => `${key}=${serialize(params[key])}`).join("") + body + ANDROID_SALT);
  }
  function webSign2(params) {
    return md52(WEB_SALT + Object.keys(params).map((key) => `${key}=${serialize(params[key])}`).sort().join("") + WEB_SALT);
  }
  const paramsKey2 = (clienttime) => md52(`${APPID2}${ANDROID_SALT}${CLIENTVER}${clienttime}`);
  function device2(anonymous = false) {
    const cookie = session.get(source)?.cookie ?? {};
    const identity = source === "kugou-lite" ? conceptDevice() : void 0;
    const bound = !anonymous && cookie.token && cookie.KUGOU_API_MID && cookie.dfid && cookie.dfid !== "-";
    const dfid = bound ? cookie.dfid : identity?.dfid || (!anonymous ? cookie.dfid : "") || "-";
    const mid = bound ? cookie.KUGOU_API_MID : identity?.mid || (!anonymous ? cookie.KUGOU_API_MID || cookie.mid : "") || md52(dfid);
    return { dfid, mid, uuid: "-", userid: anonymous ? "0" : cookie.userid || "0", token: anonymous ? "" : cookie.token || "" };
  }
  const songKey4 = (hash, mid, userid) => md52(`${hash}${config.streamSalt}${APPID2}${mid}${userid || 0}`);
  async function sendRequest(options) {
    const identity = device2(options.anonymous);
    const { dfid, mid, uuid } = identity;
    const userid = options.anonymous ? "0" : identity.userid;
    const token = options.anonymous ? "" : identity.token;
    const clienttime = Math.floor(Date.now() / 1e3);
    const params = options.clear ? { ...options.params } : { dfid, mid, uuid, appid: APPID2, clientver: CLIENTVER, userid, clienttime, ...token ? { token } : {}, ...options.params };
    const body = options.data === void 0 ? "" : Buffer.isBuffer(options.data) ? options.data : typeof options.data === "string" ? options.data : JSON.stringify(options.data);
    if (!Buffer.isBuffer(body)) params.signature = options.sign === "web" ? webSign2(params) : androidSign2(params, body);
    const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== void 0).map(([key, value]) => [key, serialize(value)]));
    const method = options.method ?? "GET";
    let response;
    try {
      response = await fetch(`${options.base ?? "https://gateway.kugou.com"}${options.path}?${query}`, {
        method,
        body: method === "GET" ? void 0 : Buffer.isBuffer(body) ? new Uint8Array(body) : body,
        headers: {
          "User-Agent": UA3,
          dfid,
          mid,
          clienttime: String(clienttime),
          "kg-rc": "1",
          "kg-thash": "5d816a0",
          "kg-rec": "1",
          "kg-rf": "B9EDA08A64250DEFFBCADDEE00F8F25F",
          ...options.router ? { "x-router": options.router } : {},
          ...method === "POST" ? { "Content-Type": "application/json" } : {},
          ...options.headers
        },
        signal: AbortSignal.timeout(TIMEOUT_MS3),
        cache: "no-store"
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === "TimeoutError";
      throw new KugouError(timedOut ? "\u9177\u72D7\u97F3\u4E50\u8BF7\u6C42\u8D85\u65F6\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5" : "\u65E0\u6CD5\u8FDE\u63A5\u9177\u72D7\u97F3\u4E50\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC", 504);
    }
    if (!response.ok) throw new KugouError(`\u9177\u72D7\u97F3\u4E50\u8FD4\u56DE\u5F02\u5E38\u72B6\u6001\uFF08${response.status}\uFF09`);
    if (options.binary) return Buffer.from(await response.arrayBuffer());
    let json;
    try {
      json = await response.json();
    } catch {
      throw new KugouError("\u9177\u72D7\u97F3\u4E50\u8FD4\u56DE\u4E86\u65E0\u6CD5\u89E3\u6790\u7684\u6570\u636E");
    }
    const code = Number(json.error_code ?? json.errcode ?? 0);
    if (code === 20028) throw new KugouError("\u9177\u72D7\u63A5\u53E3\u62D2\u7EDD\u4E86\u672C\u6B21\u8BF7\u6C42\uFF0820028\uFF1A\u9700\u8981\u5B89\u5168\u9A8C\u8BC1\uFF09", 403, code, kugouVerificationUrl(response.headers.get("ssa-code"), options.path));
    if (!options.raw) {
      if (json.status === 0 || code && code !== 0) {
        if (code === 20010 || code === 20018 || code === 30768 || code === 20017 && options.router === "cloudlist.service.kugou.com") {
          throw new KugouError(`${source === "kugou-lite" ? "\u9177\u72D7\u6982\u5FF5\u7248" : "\u9177\u72D7\u97F3\u4E50"}\u8D26\u53F7\u8BA4\u8BC1\u672A\u901A\u8FC7\uFF08${code}\uFF09\uFF0C\u767B\u5F55\u4FE1\u606F\u5DF2\u4FDD\u7559`, 401, code);
        }
        throw new KugouError(String(json.error_msg ?? json.errmsg ?? json.error ?? `\u9177\u72D7\u97F3\u4E50\u63A5\u53E3\u9519\u8BEF\uFF08${code || json.status}\uFF09`), 502, code || void 0);
      }
    }
    return json;
  }
  async function ensureDevice() {
    if (source !== "kugou-lite") return;
    try {
      await ensureConceptDevice((options) => sendRequest(options));
    } catch (error) {
      if (error instanceof KugouError) throw error;
      throw new KugouError(error instanceof Error ? error.message : "\u9177\u72D7\u8BBE\u5907\u521D\u59CB\u5316\u5931\u8D25");
    }
  }
  async function kugouRequest2(options) {
    await ensureDevice();
    return sendRequest(options);
  }
  return { source, config, APPID: APPID2, CLIENTVER, device: device2, ensureDevice, androidSign: androidSign2, webSign: webSign2, paramsKey: paramsKey2, songKey: songKey4, kugouRequest: kugouRequest2 };
}
var { device, androidSign, webSign, paramsKey, songKey: songKey2, kugouRequest } = createKugouClient();

// ../cocomusic/src/server/music/kugou/mappers.ts
var record3 = (value) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
var rows3 = (value) => Array.isArray(value) ? value.map(record3) : [];
var text3 = (value) => typeof value === "string" || typeof value === "number" ? String(value) : "";
var num3 = (value) => value !== null && value !== "" && value !== void 0 && Number.isFinite(Number(value)) ? Number(value) : void 0;
function image2(url, size = 400) {
  const value = text3(url).replace("{size}", String(size)).replace(/^http:\/\//, "https://");
  return value.startsWith("https://") ? value : void 0;
}
var songKey3 = (hash, albumId2, albumAudioId) => `${text3(hash).toLowerCase()}.${text3(albumId2)}.${text3(albumAudioId)}`;
function splitSongKey2(key) {
  const [hash, albumId2 = "", albumAudioId = ""] = key.split(".");
  return { hash: hash.toLowerCase(), albumId: albumId2, albumAudioId };
}
var titleFrom = (fileName) => {
  const name = fileName.replace(/\.(mp3|flac|m4a|aac|ogg|opus|wav|ape)$/i, "");
  const index = name.indexOf(" - ");
  return index > 0 ? name.slice(index + 3) : name;
};
function createKugouMappers(SOURCE3) {
  function track2(input) {
    const artists = input.artists.map((item) => ({ id: text3(item.id), name: text3(item.name) })).filter((item) => item.name);
    const seconds = num3(input.durationSec) ?? (num3(input.durationMs) ? Math.round(Number(input.durationMs) / 1e3) : void 0);
    return {
      id: songKey3(input.hash, input.albumId, input.albumAudioId),
      source: SOURCE3,
      title: titleFrom(text3(input.title)) || "\u672A\u77E5\u6B4C\u66F2",
      artist: artists.map((item) => item.name).join(" / ") || "\u672A\u77E5\u6B4C\u624B",
      artists,
      album: text3(input.album) || void 0,
      albumId: num3(input.albumId) ? text3(input.albumId) : void 0,
      cover: image2(input.cover, 240),
      duration: seconds,
      vip: input.vip
    };
  }
  function mapRichSong2(raw) {
    const base = record3(raw.base);
    const audio = record3(raw.audio_info);
    const album = record3(raw.album_info);
    const authors = rows3(raw.authors);
    return track2({
      hash: audio.hash_128 ?? audio.hash ?? raw.hash,
      albumId: raw.album_id ?? base.album_id ?? album.album_id,
      albumAudioId: raw.album_audio_id ?? base.album_audio_id ?? raw.audio_id,
      title: raw.songname ?? raw.audio_name ?? base.audio_name ?? raw.filename,
      artists: authors.length ? authors.map((item) => ({ id: item.author_id, name: item.author_name })) : [{ id: "", name: raw.author_name ?? base.author_name }],
      album: album.album_name ?? raw.album_name,
      cover: album.sizable_cover ?? album.cover ?? record3(raw.trans_param).union_cover,
      durationMs: audio.duration_128 ?? audio.duration ?? raw.timelength,
      vip: Number(record3(raw.privilege_download).fail_process) > 0 || Number(raw.pay_type ?? 0) > 0
    });
  }
  function mapSearchSong2(raw) {
    return track2({
      hash: raw.FileHash,
      albumId: raw.AlbumID,
      albumAudioId: raw.MixSongID,
      title: raw.OriSongName ?? raw.SongName ?? raw.FileName,
      artists: rows3(raw.Singers).map((item) => ({ id: item.id, name: item.name })),
      album: raw.AlbumName,
      cover: raw.Image,
      durationSec: raw.Duration,
      vip: Number(raw.PayType) > 0
    });
  }
  function mapListSong2(raw) {
    const album = record3(raw.albuminfo);
    return track2({
      hash: raw.hash,
      albumId: raw.album_id ?? album.id,
      albumAudioId: raw.mixsongid ?? raw.audio_id,
      title: raw.name,
      artists: rows3(raw.singerinfo).map((item) => ({ id: item.id, name: item.name })),
      album: album.name,
      cover: raw.cover,
      durationMs: raw.timelen
    });
  }
  function mapPlaylist3(raw, tag) {
    return {
      id: text3(raw.global_collection_id ?? raw.gid ?? raw.specialid),
      source: SOURCE3,
      name: text3(raw.specialname ?? raw.name),
      cover: image2(raw.flexible_cover ?? raw.imgurl ?? raw.img ?? raw.pic, 400),
      trackCount: num3(raw.song_count ?? raw.songcount ?? raw.count),
      playCount: num3(raw.play_count ?? raw.playcount),
      creator: text3(raw.nickname ?? raw.list_create_username) || void 0,
      tag: tag || text3(rows3(raw.tags)[0]?.tag_name) || void 0
    };
  }
  function mapAlbum4(raw) {
    const date = text3(raw.publish_date ?? raw.publishtime ?? raw.publish_time);
    return {
      id: text3(raw.album_id ?? raw.albumid),
      source: SOURCE3,
      name: text3(raw.album_name ?? raw.albumname),
      artist: text3(raw.author_name ?? raw.singername ?? raw.singer) || "\u672A\u77E5\u6B4C\u624B",
      cover: image2(raw.sizable_cover ?? raw.imgurl ?? raw.img, 400),
      trackCount: num3(raw.songcount ?? raw.song_count),
      publishTime: date ? Date.parse(date.slice(0, 10)) || void 0 : void 0
    };
  }
  function mapArtist4(raw) {
    return {
      id: text3(raw.singerid ?? raw.AuthorId ?? raw.author_id),
      source: SOURCE3,
      name: text3(raw.singername ?? raw.AuthorName ?? raw.author_name),
      avatar: image2(raw.imgurl ?? raw.Avatar ?? raw.sizable_avatar, 400),
      songCount: num3(raw.AudioCount ?? raw.song_count),
      albumCount: num3(raw.AlbumCount ?? raw.album_count)
    };
  }
  return { track: track2, mapRichSong: mapRichSong2, mapSearchSong: mapSearchSong2, mapListSong: mapListSong2, mapPlaylist: mapPlaylist3, mapAlbum: mapAlbum4, mapArtist: mapArtist4 };
}
var { track, mapRichSong, mapSearchSong, mapListSong, mapPlaylist: mapPlaylist2, mapAlbum: mapAlbum3, mapArtist: mapArtist3 } = createKugouMappers("kugou");

// ../cocomusic/src/server/music/kugou/cloud-list.ts
var PAGE_SIZE = 300;
async function cloudListFiles(client, userid, token, listid, maxPages = Infinity) {
  const files = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const json = await client.kugouRequest({
      method: "POST",
      path: "/v4/get_list_all_file_v3",
      router: "cloudlist.service.kugou.com",
      data: { listid, userid: Number(userid), area_code: 1, show_relate_goods: 0, pagesize: PAGE_SIZE, allplatform: 1, show_cover: 1, type: 0, token, page }
    });
    const data = record3(json.data);
    const info = rows3(data.info);
    files.push(...info);
    if (info.length < PAGE_SIZE || files.length >= (num3(data.count) ?? Infinity)) break;
  }
  return files;
}

// ../cocomusic/src/server/music/kugou/account.ts
function createKugouAccount(client = createKugouClient()) {
  const { APPID: APPID2, CLIENTVER, device: device2, kugouRequest: kugouRequest2, paramsKey: paramsKey2 } = client;
  const SOURCE3 = client.source;
  const LOGIN_BASE = "https://login-user.kugou.com";
  const SRCAPPID = 2919;
  const PUBLIC_KEY = "-----BEGIN PUBLIC KEY-----\nMIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDIAG7QOELSYoIJvTFJhMpe1s/gbjDJX51HBNnEl5HXqTW6lQ7LC8jr9fWZTwusknp+sVGzwd40MwP6U5yDE27M/X1+UR4tvOGOqp94TJtQ1EPnWGWXngpeIW5GxoQGao1rmYWAu6oi1z9XkChrsUdC6DJE5E221wf/4WLFxwAtRQIDAQAB\n-----END PUBLIC KEY-----";
  const rsaRaw = (data) => {
    const buffer = Buffer.from(JSON.stringify(data));
    return (0, import_node_crypto10.publicEncrypt)({ key: SOURCE3 === "kugou-lite" ? LITE_PUBLIC_KEY : PUBLIC_KEY, padding: import_node_crypto10.constants.RSA_NO_PADDING }, Buffer.concat([buffer, Buffer.alloc(128 - buffer.length)])).toString("hex").toUpperCase();
  };
  const rsaPkcs1 = (data) => (0, import_node_crypto10.publicEncrypt)({ key: SOURCE3 === "kugou-lite" ? LITE_PUBLIC_KEY : PUBLIC_KEY, padding: import_node_crypto10.constants.RSA_PKCS1_PADDING }, Buffer.from(JSON.stringify(data))).toString("hex").toUpperCase();
  const RANDOM_CHARS = "1234567890abcdefghijklmnopqrstuvwxyz";
  function playlistAes(data) {
    const key = Array.from((0, import_node_crypto10.randomBytes)(6), (byte) => RANDOM_CHARS[byte % RANDOM_CHARS.length]).join("");
    const hash = md52(key);
    const cipher = (0, import_node_crypto10.createCipheriv)("aes-128-cbc", hash.slice(0, 16), hash.slice(16, 32));
    return { key, body: Buffer.concat([cipher.update(JSON.stringify(data)), cipher.final()]).toString("base64") };
  }
  function playlistAesDecrypt(bytes, key) {
    const hash = md52(key);
    const decipher = (0, import_node_crypto10.createDecipheriv)("aes-128-cbc", hash.slice(0, 16), hash.slice(16, 32));
    try {
      return record3(JSON.parse(Buffer.concat([decipher.update(bytes), decipher.final()]).toString("utf8")));
    } catch {
      throw new KugouError("\u6B4C\u5355\u670D\u52A1\u54CD\u5E94\u65E0\u6CD5\u89E3\u5BC6");
    }
  }
  function current2() {
    const value = session.get(SOURCE3);
    if (!value?.cookie.token || !value.cookie.userid) throw new KugouError("\u8BF7\u5148\u767B\u5F55\u9177\u72D7\u97F3\u4E50\u8D26\u53F7", 401);
    return { userid: value.cookie.userid, token: value.cookie.token, profile: value.profile };
  }
  async function myInfo(userid, token) {
    const clienttime = Math.floor(Date.now() / 1e3);
    const json = await kugouRequest2({
      method: "POST",
      path: "/v3/get_my_info",
      router: "usercenter.kugou.com",
      params: { plat: 1 },
      data: { visit_time: clienttime, usertype: 1, p: rsaRaw({ token, clienttime }), userid: Number(userid) }
    });
    return record3(json.data);
  }
  const toProfile = (userid, info) => text3(info.nickname) ? { id: userid, source: SOURCE3, nickname: text3(info.nickname), avatar: image2(info.pic, 240), vipType: num3(info.vip_type) ?? 0 } : null;
  async function allLists(userid, token) {
    const json = await kugouRequest2({
      method: "POST",
      path: "/v7/get_all_list",
      router: "cloudlist.service.kugou.com",
      params: { plat: 1, userid: Number(userid), token },
      data: { userid: Number(userid), token, total_ver: 979, type: 2, page: 1, pagesize: 100 }
    });
    return rows3(record3(json.data).info).map((item) => {
      const name = text3(item.name);
      const createUserId = text3(item.list_create_userid);
      return {
        listid: Number(item.listid),
        gid: text3(item.global_collection_id ?? item.list_create_gid),
        name,
        cover: image2(item.pic, 400),
        count: num3(item.count),
        own: !createUserId || createUserId === userid,
        // "我喜欢" is the default favourites list (listid 2 / is_def 2 upstream).
        liked: name === "\u6211\u559C\u6B22" || Number(item.is_def) === 2,
        createUserId,
        isPrivate: Number(item.is_pri) === 1
      };
    });
  }
  async function listByGid(userid, token, gid) {
    const list = (await allLists(userid, token)).find((item) => item.gid === gid || String(item.listid) === gid);
    if (!list) throw new KugouError("\u6B4C\u5355\u4E0D\u5728\u4F60\u7684\u8D26\u53F7\u4E2D", 404);
    return list;
  }
  const fileKey = (file) => `${text3(file.hash).toLowerCase()}.${text3(file.album_id)}.${text3(file.mixsongid ?? file.album_audio_id)}`;
  async function addSongs(userid, token, listid, songs) {
    const clienttime = Math.floor(Date.now() / 1e3);
    const data = songs.map(({ id, title = "" }) => {
      const { hash, albumId: albumId2, albumAudioId } = splitSongKey2(id);
      return { number: 1, name: title, hash, size: 0, sort: 0, timelen: 0, bitrate: 0, album_id: Number(albumId2) || 0, mixsongid: Number(albumAudioId) || 0 };
    });
    await kugouRequest2({
      method: "POST",
      path: "/cloudlist.service/v6/add_song",
      params: { last_time: clienttime, last_area: "gztx", userid, token },
      data: { userid: Number(userid), token, listid, list_ver: 0, type: 0, slow_upload: 1, scene: "false;null", data }
    });
  }
  async function deleteSongs(userid, token, listid, keys) {
    const wanted = new Set(keys.map((key) => splitSongKey2(key).hash));
    const files = (await cloudListFiles(client, userid, token, listid, 20)).filter((file) => wanted.has(text3(file.hash).toLowerCase()));
    if (!files.length) return;
    await kugouRequest2({
      method: "POST",
      path: "/v4/delete_songs",
      router: "cloudlist.service.kugou.com",
      data: { listid, userid: Number(userid), data: files.map((file) => ({ fileid: Number(file.fileid) })), type: 0, token, list_ver: 0 }
    });
  }
  async function addList(userid, token, extra) {
    const clienttime = Math.floor(Date.now() / 1e3);
    const create = Number(extra.type) === 0;
    return kugouRequest2({
      method: "POST",
      path: "/cloudlist.service/v5/add_list",
      params: create ? { last_time: clienttime, last_area: "gztx", userid, token } : {},
      data: { userid: Number(userid), token, total_ver: 0, source: 1, is_pri: 0, list_create_gid: "", from_shupinmv: 0, ...extra }
    });
  }
  async function deleteList(userid, token, listid) {
    const clienttime = Math.floor(Date.now() / 1e3);
    const aes = playlistAes({ listid, total_ver: 0, type: 1 });
    const bytes = await kugouRequest2({
      method: "POST",
      path: "/v2/delete_list",
      router: "cloudlist.service.kugou.com",
      binary: true,
      params: { clienttime, key: paramsKey2(clienttime), last_area: "gztx", clientver: CLIENTVER, appid: APPID2, last_time: clienttime, p: rsaPkcs1({ aes: aes.key, uid: Number(userid), token }) },
      data: aes.body
    });
    const result = playlistAesDecrypt(bytes, aes.key);
    if (Number(result.status) !== 1 || Number(result.error_code ?? 0) !== 0) throw new KugouError(text3(result.error_msg) || "\u5220\u9664\u6B4C\u5355\u5931\u8D25");
  }
  async function renameList(userid, token, listid, name) {
    const current3 = await kugouRequest2({ method: "POST", path: "/v7/get_all_list", router: "cloudlist.service.kugou.com", params: { plat: 1, userid, token }, data: { userid: Number(userid), token, total_ver: 0, type: 2, page: 1, pagesize: 1 } });
    const aes = playlistAes({ listid, total_ver: num3(record3(current3.data).total_ver ?? current3.total_ver) ?? 0, type: 0, sort: 0, tags: "", intro: "", name });
    const clienttime = Math.floor(Date.now() / 1e3);
    const bytes = await kugouRequest2({
      method: "POST",
      path: "/v1/modify_list",
      router: "cloudlist.service.kugou.com",
      binary: true,
      params: { clienttime, key: paramsKey2(clienttime), mid: device2().mid, dfid: device2().dfid, p: rsaPkcs1({ aes: aes.key, uid: Number(userid), token }) },
      data: Buffer.from(aes.body, "base64")
    });
    let result;
    try {
      result = playlistAesDecrypt(bytes, aes.key);
    } catch {
      try {
        result = record3(JSON.parse(bytes.toString("utf8")));
      } catch {
        throw new KugouError("\u6B4C\u5355\u670D\u52A1\u54CD\u5E94\u65E0\u6CD5\u89E3\u6790");
      }
    }
    if (Number(result.status) !== 1 || Number(result.error_code ?? 0) !== 0) throw new KugouError(text3(result.error_msg ?? result.msg) || "\u91CD\u547D\u540D\u6B4C\u5355\u5931\u8D25");
  }
  const kugouAccount2 = {
    async qrCreate() {
      const json = await kugouRequest2({
        base: LOGIN_BASE,
        path: "/v2/qrcode",
        sign: "web",
        clear: false,
        anonymous: true,
        params: { appid: 1001, type: 1, plat: 4, qrcode_txt: `https://h5.kugou.com/apps/loginQRCode/html/index.html?appid=${APPID2}&`, srcappid: SRCAPPID }
      });
      const key = text3(record3(json.data).qrcode);
      if (!key) throw new KugouError("\u83B7\u53D6\u767B\u5F55\u4E8C\u7EF4\u7801\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
      return { key, url: `https://h5.kugou.com/apps/loginQRCode/html/index.html?qrcode=${key}&appid=${APPID2}` };
    },
    async qrCheck(key) {
      const json = await kugouRequest2({ base: LOGIN_BASE, path: "/v2/get_userinfo_qrcode", sign: "web", anonymous: true, params: { plat: 4, appid: APPID2, srcappid: SRCAPPID, qrcode: key, dev: "CoCo Music" } });
      const data = record3(json.data);
      const status = Number(data.status);
      if (status === 0) return { status: "expired" };
      if (status === 2) return { status: "scanned", nickname: text3(data.nickname) || void 0, avatar: image2(data.pic, 150) };
      if (status !== 4) return { status: "waiting" };
      const userid = text3(data.userid);
      const token = text3(data.token);
      if (!userid || !token) throw new KugouError("\u767B\u5F55\u72B6\u6001\u6821\u9A8C\u5931\u8D25\uFF0C\u8BF7\u91CD\u65B0\u626B\u7801");
      const { dfid, mid } = device2(true);
      const credentials = Object.fromEntries(["t1", "expires", "vip_type", "vip_token"].map((name) => [name, text3(data[name])]).filter(([, value]) => value !== "" && value !== "undefined"));
      session.set(SOURCE3, { userid, token, dfid, KUGOU_API_MID: mid, ...credentials });
      const info = await myInfo(userid, token).catch(() => ({}));
      const profile = toProfile(userid, info) ?? { id: userid, source: SOURCE3, nickname: text3(data.nickname) || "\u9177\u72D7\u7528\u6237", avatar: image2(data.pic, 240) };
      session.setProfile(SOURCE3, profile);
      return { status: "success", profile };
    },
    async profile(verifiedOnly = false) {
      const value = session.get(SOURCE3);
      if (!value?.cookie.token || !value.cookie.userid) return null;
      try {
        const profile = toProfile(value.cookie.userid, await myInfo(value.cookie.userid, value.cookie.token));
        const latest = session.get(SOURCE3);
        if (latest?.cookie.token !== value.cookie.token || latest?.cookie.userid !== value.cookie.userid) return verifiedOnly ? null : latest?.profile ?? null;
        if (!profile) return verifiedOnly ? null : value.profile ?? null;
        session.setProfile(SOURCE3, profile, value.cookie);
        return profile;
      } catch (error) {
        const latest = session.get(SOURCE3);
        if (latest?.cookie.token !== value.cookie.token || latest?.cookie.userid !== value.cookie.userid) return verifiedOnly ? null : latest?.profile ?? null;
        if (error instanceof KugouError) return verifiedOnly ? null : value.profile ?? null;
        throw error;
      }
    },
    async detail() {
      const { userid, token, profile } = current2();
      const info = await myInfo(userid, token).catch((error) => {
        if (error instanceof KugouError && error.status === 401) throw error;
        return {};
      });
      const base = toProfile(userid, info) ?? profile ?? { id: userid, source: SOURCE3, nickname: "\u9177\u72D7\u7528\u6237" };
      const lists = await allLists(userid, token).catch((error) => {
        if (error instanceof KugouError && error.status === 401) throw error;
        return [];
      });
      return {
        ...base,
        signature: text3(info.descri ?? info.signature) || void 0,
        level: num3(info.p_grade ?? info.grade),
        follows: num3(info.follows),
        followers: num3(info.fans),
        playlists: lists.filter((item) => item.own).length || void 0,
        collections: { playlists: lists.filter((item) => !item.own).length || void 0 }
      };
    },
    async logout() {
      session.clear(SOURCE3);
    },
    async likedIds() {
      const { userid, token } = current2();
      const liked = (await allLists(userid, token)).find((item) => item.liked);
      if (!liked) return [];
      return (await cloudListFiles(client, userid, token, liked.listid, 20)).map(fileKey);
    },
    async likeSong(id, like, title) {
      const { userid, token } = current2();
      if (like && !title?.trim()) throw new KugouError("\u6536\u85CF\u9177\u72D7\u6B4C\u66F2\u9700\u8981\u6B4C\u66F2\u540D\u79F0", 400);
      const liked = (await allLists(userid, token)).find((item) => item.liked);
      if (!liked) throw new KugouError("\u672A\u627E\u5230\u201C\u6211\u559C\u6B22\u201D\u6B4C\u5355", 404);
      if (like) await addSongs(userid, token, liked.listid, [{ id, title }]);
      else await deleteSongs(userid, token, liked.listid, [id]);
    },
    async userPlaylists() {
      const { userid, token } = current2();
      const lists = await allLists(userid, token);
      const mapped = lists.filter((item) => item.gid).map((item) => ({
        id: item.gid,
        source: SOURCE3,
        name: item.name,
        cover: item.cover,
        trackCount: item.count,
        own: item.own,
        liked: item.liked || void 0,
        privacy: item.isPrivate ? "private" : "public"
      }));
      return mapped.sort((a, b2) => Number(Boolean(b2.liked)) - Number(Boolean(a.liked)) || Number(b2.own) - Number(a.own));
    },
    async subscribePlaylist(id, subscribe) {
      const { userid, token } = current2();
      if (!subscribe) {
        const list = await listByGid(userid, token, id);
        await deleteList(userid, token, list.listid);
        return;
      }
      const info = await kugouRequest2({ method: "POST", path: "/v3/get_list_info", router: "pubsongs.kugou.com", data: { data: [{ global_collection_id: id }], userid: Number(userid), token } });
      const meta = rows3(info.data)[0];
      if (!meta) throw new KugouError("\u6B4C\u5355\u4E0D\u5B58\u5728", 404);
      await addList(userid, token, {
        type: 1,
        name: text3(meta.name),
        list_create_userid: Number(meta.list_create_userid),
        list_create_listid: Number(meta.list_create_listid),
        list_create_gid: text3(meta.list_create_gid ?? meta.global_collection_id)
      });
    },
    async createPlaylist(name, privacy) {
      const { userid, token } = current2();
      const json = await addList(userid, token, { type: 0, name, is_pri: privacy === "private" ? 1 : 0, list_create_userid: Number(userid), list_create_listid: 0 });
      const listid = Number(record3(json.data).listid);
      const created2 = (await allLists(userid, token)).find((item) => item.listid === listid || item.own && item.name === name);
      if (!created2?.gid) throw new KugouError("\u521B\u5EFA\u6B4C\u5355\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
      return { id: created2.gid, source: SOURCE3, name, trackCount: 0, own: true, privacy };
    },
    async deletePlaylist(id) {
      const { userid, token } = current2();
      const list = await listByGid(userid, token, id);
      if (!list.own) throw new KugouError("\u53EA\u80FD\u5220\u9664\u81EA\u5DF1\u521B\u5EFA\u7684\u6B4C\u5355", 403);
      await deleteList(userid, token, list.listid);
    },
    async renamePlaylist(id, name) {
      const { userid, token } = current2();
      const list = await listByGid(userid, token, id);
      if (!list.own) throw new KugouError("\u53EA\u80FD\u4FEE\u6539\u81EA\u5DF1\u521B\u5EFA\u7684\u6B4C\u5355", 403);
      await renameList(userid, token, list.listid, name);
    },
    async editPlaylistTracks(playlistId, trackIds, op) {
      const { userid, token } = current2();
      const list = await listByGid(userid, token, playlistId);
      if (!list.own) throw new KugouError("\u53EA\u80FD\u4FEE\u6539\u81EA\u5DF1\u521B\u5EFA\u7684\u6B4C\u5355", 403);
      if (op === "add") await addSongs(userid, token, list.listid, trackIds.map((id) => ({ id })));
      else await deleteSongs(userid, token, list.listid, trackIds);
    }
  };
  return { kugouAccount: kugouAccount2 };
}
var { kugouAccount } = createKugouAccount();

// ../cocomusic/src/server/music/kugou/catalog.ts
function createKugouCatalog(client = createKugouClient()) {
  const { APPID: APPID2, CLIENTVER, device: device2, kugouRequest: kugouRequest2, paramsKey: paramsKey2 } = client;
  const SOURCE3 = client.source;
  const { track: track2, mapAlbum: mapAlbum4, mapArtist: mapArtist4, mapListSong: mapListSong2, mapPlaylist: mapPlaylist3, mapRichSong: mapRichSong2, mapSearchSong: mapSearchSong2 } = createKugouMappers(SOURCE3);
  async function rankSongs(rankId, page, pagesize) {
    const json = await kugouRequest2({
      method: "POST",
      path: "/openapi/kmr/v2/rank/audio",
      headers: { "kg-tid": "369" },
      data: { show_portrait_mv: 1, show_type_total: 1, filter_original_remarks: 1, area_code: 1, pagesize, rank_cid: 0, type: 1, page, rank_id: Number(rankId) }
    });
    const data = record3(json.data);
    return { tracks: rows3(data.songlist).map(mapRichSong2), total: num3(data.total) ?? 0 };
  }
  async function rankList() {
    const json = await kugouRequest2({ path: "/ocean/v6/rank/list", params: { plat: 2, withsong: 1, parentid: 0 } });
    return rows3(record3(json.data).info);
  }
  async function charts4(limit) {
    const lists = (await rankList()).slice(0, limit);
    return Promise.all(lists.map(async (list) => {
      const id = text3(list.rankid);
      const { tracks } = await rankSongs(id, 1, 3).catch(() => ({ tracks: [] }));
      return {
        id,
        source: SOURCE3,
        name: text3(list.rankname),
        updateLabel: text3(list.update_frequency) ? `${text3(list.update_frequency).replace(/更新$/, "")}\u66F4\u65B0` : void 0,
        cover: image2(list.imgurl ?? list.banner_9, 400),
        entries: tracks.slice(0, 3).map((track3, index) => ({ rank: index + 1, track: track3 }))
      };
    }));
  }
  async function specialRecommend(categoryId, page, pagesize) {
    const { mid } = device2();
    const clienttime = Math.floor(Date.now() / 1e3);
    const json = await kugouRequest2({
      method: "POST",
      path: "/v2/special_recommend",
      router: "specialrec.service.kugou.com",
      data: {
        appid: APPID2,
        mid,
        clientver: CLIENTVER,
        platform: "android",
        clienttime,
        userid: Number(device2().userid) || 0,
        module_id: 1,
        page,
        pagesize,
        key: paramsKey2(clienttime),
        special_recommend: { withtag: 1, withsong: 1, sort: 1, ugc: 1, is_selected: 0, withrecommend: 1, area_code: 1, categoryid: categoryId },
        req_multi: 1,
        retrun_min: 5,
        return_special_falg: 1
      }
    });
    const data = record3(json.data);
    return { items: rows3(data.special_list), total: num3(data.total), hasNext: Number(data.has_next) === 1 };
  }
  async function newSongs(pagesize) {
    const json = await kugouRequest2({ method: "POST", path: "/musicadservice/container/v1/newsong_publish", data: { rank_id: 21608, userid: 0, page: 1, pagesize, tags: [] } });
    return rows3(json.data).map(mapRichSong2);
  }
  function dailyListener() {
    const { userid, token } = device2();
    return token && userid !== "0" ? userid : void 0;
  }
  async function dailySongs3() {
    const userid = dailyListener();
    if (!userid) throw new KugouError(`\u8BF7\u5148\u767B\u5F55${SOURCE_NAMES[SOURCE3]}\u8D26\u53F7`, 401);
    const json = await kugouRequest2({
      method: "POST",
      path: "/everyday_song_recommend",
      router: "everydayrec.service.kugou.com",
      data: { platform: "android", userid }
    });
    const songs = record3(json.data).song_list;
    if (!Array.isArray(songs)) throw new KugouError(`${SOURCE_NAMES[SOURCE3]}\u672A\u8FD4\u56DE\u6BCF\u65E5\u63A8\u8350\u6B4C\u66F2\u5217\u8868`);
    const tracks = rows3(songs).map((song) => {
      const singers = rows3(song.singerinfo);
      return track2({
        hash: song.hash || song.hash_128,
        albumId: song.album_id,
        albumAudioId: song.album_audio_id ?? song.mixsongid,
        title: song.songname || song.filename,
        artists: singers.length ? singers.map((s) => ({ id: s.id, name: s.name })) : [{ id: "", name: song.author_name }],
        album: song.album_name,
        cover: song.sizable_cover || record3(song.trans_param).union_cover,
        durationSec: song.time_length,
        vip: Number(song.pay_type) > 0
      });
    });
    return { tracks: tracks.filter((song) => validId(SOURCE3, "song", song.id)) };
  }
  async function featured4() {
    const loggedIn = Boolean(dailyListener());
    const [special, tracks, chartList] = await Promise.all([
      specialRecommend(0, 1, 30),
      loggedIn ? dailySongs3().then((result) => result.tracks) : newSongs(9),
      charts4(2)
    ]);
    const pool = special.items.map((item) => mapPlaylist3(item, text3(item.show) || "\u63A8\u8350\u6B4C\u5355"));
    const offset = pool.length > 12 ? Math.floor(Math.random() * Math.min(pool.length - 11, 18)) : 0;
    return { playlists: pool.slice(offset, offset + 12), tracks, charts: chartList, dailySongs: loggedIn };
  }
  async function newReleases4() {
    const [tracks, albums] = await Promise.all([
      newSongs(9),
      kugouRequest2({ method: "POST", path: "/musicadservice/v1/mobile_newalbum_sp", data: { apiver: 20, token: "", page: 1, pagesize: 12, withpriv: 1 } })
    ]);
    const data = record3(albums.data);
    const list = ["chn", "eur", "jpn", "kor"].flatMap((key) => rows3(data[key]));
    return { tracks, albums: list.slice(0, 12).map(mapAlbum4) };
  }
  async function topArtists4(limit) {
    const json = await kugouRequest2({ path: "/ocean/v6/singer/list", params: { musician: 0, sextype: 0, showtype: 2, type: 0, hotsize: Math.max(limit, 10), filter: 0 } });
    return rows3(record3(json.data).info).flatMap((group) => rows3(group.singer)).slice(0, limit).map(mapArtist4);
  }
  let categoryIds2 = null;
  async function categories4() {
    const json = await kugouRequest2({ method: "POST", path: "/pubsongs/v1/get_tags_by_type", data: { tag_type: "collection", tag_id: 0, source: 3 } });
    categoryIds2 = /* @__PURE__ */ new Map();
    return rows3(json.data).map((group) => {
      const options = rows3(group.son).filter((item) => text3(item.tag_name));
      for (const item of options) categoryIds2.set(text3(item.tag_name), Number(item.tag_id));
      return { id: text3(group.tag_id), label: text3(group.tag_name), options: options.map((item) => text3(item.tag_name)) };
    }).filter((group) => group.options.length);
  }
  async function playlists4({ category, cursor, limit }) {
    if (category && !categoryIds2) await categories4().catch(() => void 0);
    const id = category && categoryIds2?.get(category) || 0;
    const page = Math.max(1, Number(cursor) || 1);
    const result = await specialRecommend(id, page, limit);
    const items = result.items.slice(0, limit).map((item) => mapPlaylist3(item, category || void 0));
    const hasMore = result.hasNext && items.length > 0;
    return { items, total: result.total ?? (page - 1) * limit + items.length, hasMore, cursor: hasMore ? String(page + 1) : void 0 };
  }
  const isRankId = (id) => /^\d+$/.test(id);
  async function chartDetail2(id, offset, limit) {
    const page = Math.floor(offset / limit) + 1;
    const [info, songs] = await Promise.all([
      kugouRequest2({ path: "/ocean/v6/rank/info", params: { rank_cid: 0, rankid: id, with_album_img: 1, zone: "" } }),
      rankSongs(id, page, limit)
    ]);
    const data = record3(info.data);
    if (!text3(data.rankname)) throw new KugouError("\u699C\u5355\u4E0D\u5B58\u5728", 404);
    const start = (page - 1) * limit;
    return {
      info: {
        kind: "playlist",
        id,
        source: SOURCE3,
        name: text3(data.rankname),
        cover: image2(data.img_9 ?? data.banner_9 ?? data.imgurl, 480),
        description: text3(data.intro).replace(/\r/g, "") || void 0,
        owner: { name: "\u9177\u72D7\u97F3\u4E50" },
        trackCount: songs.total || songs.tracks.length,
        playCount: num3(data.play_times),
        updatedAt: num3(data.timestamp) ? Number(data.timestamp) * 1e3 : void 0
      },
      tracks: songs.tracks,
      offset: start,
      hasMore: start + songs.tracks.length < songs.total
    };
  }
  async function publicFilesPage(id, offset, limit) {
    const songs = await kugouRequest2({
      path: "/pubsongs/v2/get_other_list_file_nofilt",
      params: { area_code: 1, begin_idx: offset, plat: 1, type: 1, mode: 1, personal_switch: 1, extend_fields: "abtags,hot_cmt,popularization", pagesize: limit, global_collection_id: id }
    });
    const data = record3(songs.data);
    return { files: rows3(data.songs), count: num3(data.count) };
  }
  async function loadPlaylist(id, offset, limit) {
    const { userid, token } = device2();
    const info = await kugouRequest2({ method: "POST", path: "/v3/get_list_info", router: "pubsongs.kugou.com", data: { data: [{ global_collection_id: id }], userid: Number(userid) || 0, token } });
    const meta = rows3(info.data)[0];
    if (!meta || !text3(meta.name)) throw new KugouError("\u6B4C\u5355\u4E0D\u5B58\u5728\u6216\u672A\u516C\u5F00", 404);
    const collection = /^collection_\d+_(\d+)_(\d+)_/.exec(id);
    const own = Boolean(token && (text3(meta.list_create_userid) === userid || collection?.[1] === userid));
    const listid = Number(meta.list_create_listid ?? collection?.[2]);
    let files;
    let count;
    if (limit === void 0) {
      if (own) {
        files = await cloudListFiles(client, userid, token, listid);
      } else {
        files = [];
        const pageSize = 300;
        do {
          const page = await publicFilesPage(id, files.length, pageSize);
          files.push(...page.files);
          count = page.count ?? num3(meta.count);
          if (!page.files.length || count === void 0 && page.files.length < pageSize) break;
        } while (count === void 0 || files.length < count);
      }
      files.reverse().sort((a, b2) => (num3(b2.collecttime) ?? 0) - (num3(a.collecttime) ?? 0));
    } else if (own) {
      const songs = await kugouRequest2({
        method: "POST",
        path: "/v4/get_list_all_file_v3",
        router: "cloudlist.service.kugou.com",
        data: { listid, userid: Number(userid), token, type: 0, page: Math.floor(offset / limit) + 1, pagesize: limit, area_code: 1, allplatform: 1, show_cover: 1 }
      });
      const data = record3(songs.data);
      files = rows3(data.info);
      count = num3(data.count ?? meta.count);
    } else {
      const page = await publicFilesPage(id, offset, limit);
      files = page.files;
      count = page.count ?? num3(meta.count);
    }
    const tracks = files.map(mapListSong2).filter((track3) => validId(SOURCE3, "song", track3.id));
    const total = count ?? tracks.length;
    return {
      info: {
        kind: "playlist",
        id,
        source: SOURCE3,
        name: text3(meta.name),
        cover: image2(meta.pic, 480),
        description: text3(meta.intro).trim() || void 0,
        owner: text3(meta.list_create_username) ? { name: text3(meta.list_create_username), avatar: image2(meta.create_user_pic, 150) } : void 0,
        tags: text3(meta.tags).split(",").map((tag) => tag.trim()).filter(Boolean),
        trackCount: total,
        playCount: num3(meta.heat) || void 0,
        subscribedCount: num3(meta.collect_total) || void 0,
        createdAt: num3(meta.create_time) ? Number(meta.create_time) * 1e3 : void 0,
        updatedAt: num3(meta.update_time) ? Number(meta.update_time) * 1e3 : void 0
      },
      tracks,
      offset,
      hasMore: offset + tracks.length < total
    };
  }
  function playlistDetail4(id, offset, limit) {
    return isRankId(id) ? chartDetail2(id, offset, limit) : loadPlaylist(id, offset, limit);
  }
  function playlistByCollectionTime(id) {
    return loadPlaylist(id, 0);
  }
  async function albumSongs(id) {
    const pagesize = 50;
    const tracks = [];
    let total = 0;
    for (let page = 1; page <= 10; page += 1) {
      const json = await kugouRequest2({ method: "POST", path: "/v1/album_audio/lite", router: "openapi.kugou.com", headers: { "kg-tid": "255" }, data: { album_id: id, is_buy: "", page, pagesize } });
      const data = record3(json.data);
      const list = rows3(data.songs).map(mapRichSong2);
      total = num3(data.total) ?? total;
      tracks.push(...list);
      if (!list.length || tracks.length >= total) break;
    }
    return { tracks, total: total || tracks.length };
  }
  async function albumDetail4(id) {
    const [info, songs] = await Promise.all([
      kugouRequest2({ method: "POST", path: "/kmr/v2/albums", router: "openapi.kugou.com", headers: { "kg-tid": "255" }, data: { data: [{ album_id: id }], is_buy: 0 } }),
      albumSongs(id)
    ]);
    const album = rows3(info.data)[0];
    if (!album || !text3(album.album_name)) throw new KugouError("\u4E13\u8F91\u4E0D\u5B58\u5728\u6216\u5DF2\u4E0B\u67B6", 404);
    const authors = rows3(album.authors);
    return {
      info: {
        kind: "album",
        id,
        source: SOURCE3,
        name: text3(album.album_name),
        cover: image2(album.sizable_cover, 800),
        description: text3(album.intro).trim() || void 0,
        owner: { name: text3(album.author_name) || "\u672A\u77E5\u6B4C\u624B", avatar: image2(authors[0]?.sizable_avatar, 150) },
        tags: [text3(album.type_name ?? album.category_name), text3(album.language)].filter(Boolean),
        trackCount: songs.total,
        createdAt: Date.parse(text3(album.publish_date)) || void 0,
        company: text3(album.publish_company) || void 0
      },
      tracks: songs.tracks,
      offset: 0,
      hasMore: false
    };
  }
  async function authorSongs(id, page, pagesize) {
    const { mid } = device2();
    const clienttime = Math.floor(Date.now() / 1e3);
    return kugouRequest2({
      method: "POST",
      base: "https://openapi.kugou.com",
      path: "/kmr/v1/audio_group/author",
      router: "openapi.kugou.com",
      headers: { "kg-tid": "220" },
      data: { appid: APPID2, clientver: CLIENTVER, mid, clienttime, key: paramsKey2(clienttime), author_id: id, pagesize, page, sort: 1, area_code: "all" }
    });
  }
  async function authorAlbums(id, page, pagesize) {
    return kugouRequest2({
      method: "POST",
      path: "/kmr/v1/author/albums",
      router: "openapi.kugou.com",
      headers: { "kg-tid": "36" },
      data: { author_id: id, pagesize, page, sort: 3, category: 1, area_code: "all" }
    });
  }
  async function artistInfo4(id) {
    const json = await kugouRequest2({ method: "POST", path: "/kmr/v3/author", router: "openapi.kugou.com", headers: { "kg-tid": "36" }, data: { author_id: id } });
    const data = record3(json.data);
    if (!text3(data.author_name)) throw new KugouError("\u6B4C\u624B\u4E0D\u5B58\u5728", 404);
    const [songs, albums] = await Promise.allSettled([authorSongs(id, 1, 1), authorAlbums(id, 1, 1)]);
    const longIntro = rows3(data.long_intro).map((item) => `${text3(item.title) ? `${text3(item.title)}
` : ""}${text3(item.content)}`).join("\n\n");
    return {
      id,
      source: SOURCE3,
      name: text3(data.author_name),
      avatar: image2(data.sizable_avatar, 480),
      alias: [text3(data.alias), text3(data.english_name)].filter(Boolean),
      identity: text3(data.identity_name ?? data.identity) && !/^\d+$/.test(text3(data.identity_name ?? data.identity)) ? text3(data.identity_name ?? data.identity) : void 0,
      description: (longIntro || text3(data.intro)).trim() || void 0,
      songCount: songs.status === "fulfilled" ? num3(songs.value.total) : num3(data.song_count),
      albumCount: albums.status === "fulfilled" ? num3(albums.value.total) : num3(data.album_count)
    };
  }
  const pageOf = (offset, limit) => Math.floor(offset / limit) + 1;
  async function artistSongs4(id, offset, limit) {
    const json = await authorSongs(id, pageOf(offset, limit), limit);
    const items = rows3(json.data).map(mapRichSong2);
    const total = num3(json.total) ?? offset + items.length;
    return { items, total, hasMore: items.length > 0 && offset + items.length < total };
  }
  async function artistAlbums4(id, offset, limit) {
    const json = await authorAlbums(id, pageOf(offset, limit), limit);
    const items = rows3(json.data).map(mapAlbum4);
    const total = num3(json.total) ?? offset + items.length;
    return { items, total, hasMore: items.length > 0 && offset + items.length < total };
  }
  const SEARCH_PATHS = { song: "/v3/search/song", playlist: "/v1/search/special", album: "/v1/search/album", artist: "/v1/search/author" };
  async function searchRaw(keyword, type, page, pagesize) {
    const json = await kugouRequest2({
      path: SEARCH_PATHS[type],
      router: "complexsearch.kugou.com",
      params: { albumhide: 0, iscorrection: 1, keyword, nocollect: 0, page, pagesize, platform: "AndroidFilter" }
    });
    const data = record3(json.data);
    return { list: rows3(data.lists), total: num3(data.total) ?? 0 };
  }
  async function search4(keyword, type, offset, limit) {
    const { list, total } = await searchRaw(keyword, type, pageOf(offset, limit), limit);
    const page = (items) => ({ items, total: Math.max(total, offset + items.length), hasMore: items.length > 0 && offset + items.length < total });
    if (type === "playlist") return { type, ...page(list.map((item) => mapPlaylist3(item))) };
    if (type === "album") return { type, ...page(list.map(mapAlbum4)) };
    if (type === "artist") return { type, ...page(list.map(mapArtist4)) };
    return { type: "song", ...page(list.map(mapSearchSong2)) };
  }
  const close = (keyword, name) => Boolean(name) && (name === keyword || keyword.includes(name) || name.includes(keyword));
  async function bestMatch4(keyword) {
    const [artists, albums] = await Promise.allSettled([searchRaw(keyword, "artist", 1, 1), searchRaw(keyword, "album", 1, 1)]);
    const artist = artists.status === "fulfilled" ? artists.value.list[0] : void 0;
    const album = albums.status === "fulfilled" ? albums.value.list[0] : void 0;
    return {
      artist: artist && close(keyword, text3(artist.AuthorName)) ? mapArtist4(artist) : void 0,
      album: album && close(keyword, text3(album.albumname)) ? mapAlbum4(album) : void 0
    };
  }
  async function suggest4(keyword) {
    const [tips, songs, artists, lists] = await Promise.allSettled([
      kugouRequest2({ path: "/v2/getSearchTip", router: "searchtip.kugou.com", params: { AlbumTipCount: 0, CorrectTipCount: 0, MVTipCount: 0, MusicTipCount: 8, radiotip: 0, keyword } }),
      searchRaw(keyword, "song", 1, 4),
      searchRaw(keyword, "artist", 1, 2),
      searchRaw(keyword, "playlist", 1, 2)
    ]);
    const keywords = tips.status === "fulfilled" ? rows3(tips.value.data).flatMap((group) => rows3(group.RecordDatas)).map((item) => text3(item.HintInfo)).filter(Boolean) : [];
    const value = (result, map) => result.status === "fulfilled" ? result.value.list.map(map) : [];
    return {
      keywords: [...new Set(keywords)].slice(0, 6),
      songs: value(songs, mapSearchSong2),
      artists: value(artists, mapArtist4).filter((item) => close(keyword, item.name)),
      albums: [],
      playlists: value(lists, (raw) => mapPlaylist3(raw))
    };
  }
  async function searchDiscovery4() {
    const json = await kugouRequest2({ path: "/api/v3/search/hot_tab", router: "msearch.kugou.com", params: { navid: 1, plat: 2 } });
    const tab = rows3(record3(json.data).list)[0];
    const hot = rows3(tab?.keywords).map((item) => ({
      keyword: text3(item.keyword),
      note: text3(item.reason) && text3(item.reason) !== text3(item.keyword) ? text3(item.reason) : void 0
    })).filter((item) => item.keyword);
    return { hot: hot.slice(0, 20) };
  }
  return { featured: featured4, dailySongs: dailySongs3, newReleases: newReleases4, topArtists: topArtists4, charts: charts4, categories: categories4, playlists: playlists4, playlistDetail: playlistDetail4, playlistByCollectionTime, albumDetail: albumDetail4, search: search4, bestMatch: bestMatch4, suggest: suggest4, searchDiscovery: searchDiscovery4, artistInfo: artistInfo4, artistSongs: artistSongs4, artistAlbums: artistAlbums4 };
}
var { featured: featured3, newReleases: newReleases3, topArtists: topArtists3, charts: charts3, categories: categories3, playlists: playlists3, playlistDetail: playlistDetail3, albumDetail: albumDetail3, search: search3, bestMatch: bestMatch3, suggest: suggest3, searchDiscovery: searchDiscovery3, artistInfo: artistInfo3, artistSongs: artistSongs3, artistAlbums: artistAlbums3 } = createKugouCatalog();

// ../cocomusic/src/server/music/kugou/playback.ts
var import_node_zlib = require("node:zlib");
function extractKugouChorus(offset, totalSeconds = 0) {
  const startMs = num3(offset.start_ms) ?? 0;
  const endMs = num3(offset.end_ms) ?? 0;
  if (startMs < 5e3 || endMs <= startMs) return void 0;
  const start = Math.round(startMs / 1e3);
  const end = Math.round(endMs / 1e3);
  const span = end - start;
  if (span < 8) return void 0;
  if (totalSeconds > 0 && span > totalSeconds * 0.75) return void 0;
  return { start, end };
}
function mapKugouStream(id, json, url) {
  const bytes = num3(json.fileSize ?? json.filesize) ?? 0;
  const seconds = num3(json.timeLength) ?? 0;
  const bitrate = num3(json.bitRate ?? json.bitrate) || (bytes > 0 && seconds > 0 ? Math.round(bytes * 8 / seconds) : void 0);
  const format = text3(json.extName ?? json.extname).toLowerCase();
  const q = text3(json.q ?? json.quality).toLowerCase();
  const level = q === "high" || q === "hires" ? "hires" : ["flac", "ape", "wav"].includes(format) || q === "flac" ? "lossless" : bitrate ? bitrate >= 256e3 ? "exhigh" : bitrate >= 16e4 ? "higher" : "standard" : q === "320" ? "exhigh" : q === "128" ? "standard" : void 0;
  const offset = record3(json.hash_offset);
  const start = num3(offset.start_ms) ?? 0;
  const end = num3(offset.end_ms) ?? 0;
  const isTrial = Number(offset.file_type) === 0 && end > start;
  const chorus = !isTrial ? extractKugouChorus(offset, seconds) : void 0;
  return {
    id,
    url,
    level,
    bitrate,
    trial: isTrial ? { start: start / 1e3, end: end / 1e3 } : void 0,
    ...chorus ? { chorus } : {}
  };
}
function createKugouPlayback(client = createKugouClient()) {
  const { APPID: APPID2, CLIENTVER, device: device2, kugouRequest: kugouRequest2 } = client;
  const SOURCE3 = client.source;
  const streamKey = client.songKey;
  const QUALITIES = [
    ...SOURCE3 === "kugou-lite" ? [{ level: "hires", quality: "high" }] : [],
    { level: "lossless", quality: "flac" },
    { level: "exhigh", quality: "320" },
    { level: "standard", quality: "128" }
  ];
  const ORDER2 = ["hires", "lossless", "exhigh", "higher", "standard"];
  const COMMENT_CODE = "fc4be23b4e972707f36b8a828a93ba8a";
  const COLLECTION_THREADS = {
    playlist: { code: "ca53b96fe5a1d9c22d71c8f522ef7c4f", content_type: 0, tag: 5 },
    album: { code: "94f1792ced1df89aa68a7939eaf2efca" }
  };
  async function conceptResources(hash, albumId2, behavior) {
    const json = await kugouRequest2({
      method: "POST",
      path: "/v2/get_res_privilege/lite",
      router: "media.store.kugou.com",
      data: {
        appid: APPID2,
        clientver: CLIENTVER,
        area_code: 1,
        behavior,
        need_hash_offset: 1,
        relate: 1,
        support_verify: 1,
        // Including album_audio_id here suppresses some standard Ogg resources.
        resource: [{ type: "audio", page_id: 0, hash, album_id: albumId2 || 0 }],
        qualities: ["128", "320", "flac", "high", "viper_atmos", "viper_tape", "viper_clear", "super", "multitrack"]
      }
    });
    const resource = rows3(json.data)[0];
    if (!resource) throw new KugouError("\u9177\u72D7\u672A\u8FD4\u56DE\u6B4C\u66F2\u8D44\u6E90\u4FE1\u606F\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
    return resource;
  }
  async function streamUrl(hash, albumId2, albumAudioId, quality, freePart, behavior = "play") {
    const { mid, userid } = device2();
    const config = client.config;
    let auth2 = {};
    if (SOURCE3 === "kugou-lite" && device2().token && behavior === "play") {
      const user = await kugouRequest2({ path: "/v1/user_verify", router: "trackercdngz.kugou.com", params: { module_id: 51 } });
      const authorization = text3(record3(user.data).auth);
      if (!authorization.trim()) throw new KugouError("\u9177\u72D7\u672A\u8FD4\u56DE\u7528\u6237\u64AD\u653E\u6388\u6743\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
      const authorized = await kugouRequest2({ path: "/v1/authorization", router: "trackercdngz.kugou.com", params: { module_id: 51, authorization, album_audio_id: Number(albumAudioId) || 0, hash, clientver: 11561 } });
      auth2 = record3(authorized.data);
      if (!auth2.auth && !auth2.open_time) throw new KugouError("\u9177\u72D7\u672A\u8FD4\u56DE\u6B4C\u66F2\u64AD\u653E\u6388\u6743\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
    }
    const json = await kugouRequest2({
      // The authorized /tracker path is routed by the gateway itself. Sending
      // it to the legacy trackercdn router returns HTTP 404 for signed-in users.
      path: auth2.auth || auth2.open_time ? "/tracker/v5/url" : "/v5/url",
      router: auth2.auth || auth2.open_time ? void 0 : "trackercdn.kugou.com",
      raw: true,
      params: {
        album_id: Number(albumId2) || 0,
        area_code: 1,
        hash,
        ssa_flag: "is_fromtrack",
        version: 11430,
        page_id: config.pageId,
        quality,
        album_audio_id: Number(albumAudioId) || 0,
        behavior,
        pid: config.pid,
        cmd: 26,
        pidversion: 3001,
        ppage_id: config.parentPage,
        cdnBackup: 1,
        module: "",
        key: streamKey(hash, mid, userid),
        ...SOURCE3 === "kugou-lite" ? { need_ogg: 1 } : {},
        ...auth2.auth || auth2.open_time ? { auth: text3(auth2.auth), open_time: text3(auth2.open_time) || 0, module_id: 51, need_m: 0, mtype: 0, ptype: 0, clientver: 11561 } : { IsFreePart: freePart ? 1 : 0, clientver: 11430 }
      }
    });
    const code = Number(json.error_code ?? json.errcode ?? 0);
    if ([20010, 20018, 30768].includes(code)) throw new KugouError("\u9177\u72D7\u8D26\u53F7\u8BA4\u8BC1\u672A\u901A\u8FC7", 401, code);
    const restricted = Array.isArray(json.fail_process) && json.fail_process.length > 0;
    const invalid = (Number(json.status) === 0 || code !== 0 || !Array.isArray(json.url)) && !restricted;
    const error = invalid ? new KugouError(text3(json.error_msg ?? json.error) || "\u9177\u72D7\u672A\u8FD4\u56DE\u6709\u6548\u7684\u64AD\u653E\u6388\u6743\u7ED3\u679C", 502, code || void 0) : void 0;
    const urls = Array.isArray(json.url) ? json.url.map(text3).filter((url) => /^https?:\/\//.test(url)) : [];
    return { json, url: urls[0] ?? "", restricted, error };
  }
  async function resolveSource2(key, quality = "exhigh", behavior = "play") {
    await client.ensureDevice();
    const { hash, albumId: albumId2, albumAudioId } = splitSongKey2(key);
    const start = Math.max(0, ORDER2.indexOf(quality === "hires" && SOURCE3 === "kugou" ? "lossless" : quality === "higher" ? "standard" : quality));
    const candidates = QUALITIES.filter((item) => ORDER2.indexOf(item.level) >= start);
    const resource = SOURCE3 === "kugou-lite" && device2().token && behavior === "play" ? await conceptResources(hash, albumId2, behavior) : void 0;
    const transOffset = record3(record3(resource?.trans_param).hash_offset);
    const resourceDuration = num3(record3(resource?.info).duration) ?? 0;
    const resourceChorus = extractKugouChorus(transOffset, resourceDuration > 1e3 ? resourceDuration / 1e3 : resourceDuration);
    const goods = rows3(resource?.relate_goods);
    const resolvedAlbum = text3(resource?.album_id) || albumId2;
    const resolvedAudio = text3(resource?.album_audio_id) || albumAudioId;
    let paid = false;
    let trackerError;
    let preview;
    for (const candidate of candidates) {
      const good = goods.find((item) => text3(item.quality) === candidate.quality && Number(item.status) === 1) ?? goods.find((item) => text3(item.quality) === candidate.quality);
      if (resource && goods.length && candidate.quality !== "128" && (!good || Number(good.status) === 0)) {
        paid ||= Number(good?.privilege) > 0;
        continue;
      }
      const oggHash = candidate.quality === "128" || candidate.quality === "320" ? text3(record3(resource?.trans_param)[`ogg_${candidate.quality}_hash`]) : "";
      const resourceHash = oggHash || text3(good?.hash) || hash;
      const { json: json2, url: url2, restricted: restricted2, error: error2 } = await streamUrl(resourceHash, resolvedAlbum, resolvedAudio, candidate.quality, false, behavior);
      paid ||= restricted2;
      trackerError ??= error2;
      if (url2) {
        const result = mapKugouStream(key, json2, url2);
        if (!result.trial) return resourceChorus && !result.chorus ? { ...result, chorus: resourceChorus } : result;
        preview ??= result;
      }
    }
    if (preview) return preview;
    if (resource && trackerError) throw trackerError;
    if (resource && paid && behavior === "play") throw new PlaybackUnavailableError("\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u6B4C\u66F2\u64AD\u653E\u6743\u76CA", 403);
    if (resource) throw new KugouError(paid ? "\u5F53\u524D\u8D26\u53F7\u6CA1\u6709\u53EF\u7528\u7684\u6B4C\u66F2\u64AD\u653E\u6743\u76CA" : "\u9177\u72D7\u672A\u8FD4\u56DE\u53EF\u7528\u7684\u64AD\u653E\u5730\u5740", 403);
    const { json, url, restricted, error } = await streamUrl(hash, albumId2, albumAudioId, "128", true, behavior);
    if (url) {
      const clip = mapKugouStream(key, json, url);
      return clip.trial ? clip : { ...clip, trial: { start: 0, end: num3(json.timeLength) || 60 } };
    }
    if (error || trackerError) throw error ?? trackerError;
    const message = paid || restricted ? "\u8BE5\u6B4C\u66F2\u9700\u8981\u9177\u72D7\u97F3\u4E50\u4F1A\u5458\u6216\u8D2D\u4E70\u540E\u64AD\u653E" : "\u8BE5\u6B4C\u66F2\u6682\u65E0\u7248\u6743\uFF0C\u65E0\u6CD5\u64AD\u653E";
    if (behavior === "play") throw new PlaybackUnavailableError(message, 404);
    throw new KugouError(message, 404);
  }
  const songSource4 = (key, quality) => resolveSource2(key, quality, "play");
  const downloadSource2 = (key, quality) => resolveSource2(key, quality, "download");
  const KRC_KEY = [64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 206, 210, 110, 105];
  function decodeKrc(content) {
    if (!content) return "";
    const bytes = Buffer.from(content, "base64").subarray(4);
    for (let index = 0; index < bytes.length; index += 1) bytes[index] ^= KRC_KEY[index % KRC_KEY.length];
    return (0, import_node_zlib.inflateSync)(bytes).toString("utf8");
  }
  async function lyrics4(key) {
    const { hash, albumAudioId } = splitSongKey2(key);
    const found = await kugouRequest2({
      base: "https://lyrics.kugou.com",
      path: "/v1/search",
      clear: true,
      raw: true,
      params: { album_audio_id: albumAudioId, appid: APPID2, clientver: CLIENTVER, duration: 0, hash, keyword: "", lrctxt: 1, man: "no" }
    });
    const candidate = rows3(found.candidates)[0];
    if (!candidate) return { lines: [], synced: false };
    const download = (fmt) => kugouRequest2({
      base: "https://lyrics.kugou.com",
      path: "/download",
      raw: true,
      params: { ver: 1, client: "android", id: text3(candidate.id), accesskey: text3(candidate.accesskey), fmt, charset: "utf8" }
    });
    const krc = await download("krc").then((json2) => decodeKrc(text3(json2.content))).catch(() => "");
    const words = krc ? parseWordLyrics(krc) : [];
    const json = await download("lrc");
    const lrc = text3(json.content) ? Buffer.from(text3(json.content), "base64").toString("utf8") : "";
    if (!lrc.trim() && !words.length) return { lines: [], synced: false };
    const built = lrc.trim() ? buildLyrics(lrc) : { lines: words, synced: true };
    const result = words.length && built.synced ? { ...built, lines: attachWords(built.lines, words) } : built;
    if (result.lines.length <= 2 && result.lines.some((line) => /纯音乐/.test(line.text))) return { lines: [], synced: false, instrumental: true };
    return result;
  }
  function mapComment3(item) {
    const ext = (() => {
      try {
        return record3(JSON.parse(text3(item.extdata) || "{}"));
      } catch {
        return {};
      }
    })();
    return {
      id: text3(item.id),
      content: text3(item.content),
      time: Date.parse(text3(item.addtime).replace(" ", "T") + "+08:00") || 0,
      likedCount: num3(record3(item.like).count) ?? 0,
      replyCount: num3(item.reply_num) || void 0,
      location: text3(ext.city) || void 0,
      user: { id: text3(item.user_id), nickname: text3(item.user_name) || "\u9177\u72D7\u7528\u6237", avatar: image2(item.user_pic, 150), vip: Number(item.vip_type) > 0 },
      replyTo: text3(item.pcontent) ? { nickname: text3(item.puser) || "\u9177\u72D7\u7528\u6237", content: text3(item.pcontent) } : void 0,
      liked: record3(item.like).haslike === true,
      floor: text3(item.special_child_id) || void 0
    };
  }
  const byTime = (list) => [...list].sort((a, b2) => text3(b2.addtime).localeCompare(text3(a.addtime)));
  const byLikes = (list) => [...list].sort((a, b2) => (num3(record3(b2.like).count) ?? 0) - (num3(record3(a.like).count) ?? 0));
  function commentPage(json, list, page, limit) {
    const total = num3(json.count) ?? list.length;
    const items = list.map(mapComment3);
    const maxPage = num3(json.maxPage) ?? Infinity;
    const hasMore = items.length > 0 && page < maxPage && page * limit < total;
    return { items, total, hasMore, cursor: hasMore ? String(page + 1) : void 0 };
  }
  async function collectionComments(target, id, sort, page, limit) {
    const json = await kugouRequest2({
      method: "POST",
      path: "/m.comment.service/v1/cmtlist",
      raw: true,
      params: { childrenid: id, ...COLLECTION_THREADS[target], need_show_image: 1, p: page, pagesize: limit, show_classify: 1, show_hotword_list: 1 }
    });
    const list = rows3(json.list);
    return commentPage(json, sort === "hot" ? byLikes(list) : sort === "latest" ? byTime(list) : list, page, limit);
  }
  async function comments4(key, sort, cursor, limit, target = "song") {
    if (target !== "song") return collectionComments(target, key, sort, Math.max(1, Number(cursor) || 1), limit);
    const { albumAudioId } = splitSongKey2(key);
    if (!albumAudioId) return { items: [], total: 0, hasMore: false };
    const page = Math.max(1, Number(cursor) || 1);
    const thread = () => kugouRequest2({
      method: "POST",
      path: "/mcomment/v1/cmtlist",
      raw: true,
      params: { mixsongid: albumAudioId, need_show_image: 1, p: page, pagesize: limit, show_classify: 1, show_hotword_list: 1, extdata: "0", code: COMMENT_CODE }
    });
    let json = sort === "hot" ? await kugouRequest2({
      method: "POST",
      path: "/mcomment/v1/cmt_classify_list",
      raw: true,
      params: { mixsongid: albumAudioId, need_show_image: 1, page, pagesize: limit, type_id: 13, extdata: "0", code: COMMENT_CODE, sort_method: 1 }
    }).catch(() => ({})) : await thread();
    const hotFallback = sort === "hot" && !rows3(json.list).length;
    if (hotFallback) json = await thread();
    let list = rows3(json.list);
    if (sort === "latest") list = byTime(list);
    if (hotFallback) list = byLikes(list);
    return commentPage(json, list, page, limit);
  }
  async function commentReplies3(target, id, commentId, floor, cursor, limit) {
    const page = Math.max(1, Number(cursor) || 1);
    const thread = target === "song" ? { path: "/mcomment/v1/hot_replylist", params: { mixsongid: splitSongKey2(id).albumAudioId, childrenid: floor ?? "", code: COMMENT_CODE } } : { path: "/m.comment.service/v1/hot_replylist", params: { childrenid: id, code: text3(COLLECTION_THREADS[target].code) } };
    const json = await kugouRequest2({
      method: "POST",
      path: thread.path,
      raw: true,
      params: { ...thread.params, tid: commentId, need_show_image: 1, p: page, pagesize: limit, show_classify: 1, show_hotword_list: 1 }
    });
    const items = rows3(json.list).map(mapComment3);
    const total = num3(json.comments_num) ?? items.length;
    const hasMore = items.length > 0 && page * limit < total;
    return { items, total, hasMore, cursor: hasMore ? String(page + 1) : void 0 };
  }
  async function songStats4(key) {
    const { albumAudioId } = splitSongKey2(key);
    if (!albumAudioId) return {};
    const [fav, thread] = await Promise.allSettled([
      kugouRequest2({ path: "/count/v1/audio/mget_collect", params: { mixsongids: albumAudioId } }),
      comments4(key, "recommend", void 0, 1)
    ]);
    return {
      likeCount: fav.status === "fulfilled" ? num3(rows3(record3(fav.value.data).list)[0]?.count) : void 0,
      commentCount: thread.status === "fulfilled" ? thread.value.total : void 0
    };
  }
  return { songSource: songSource4, downloadSource: downloadSource2, lyrics: lyrics4, songStats: songStats4, comments: comments4, commentReplies: commentReplies3 };
}
var { songSource: songSource3, lyrics: lyrics3, songStats: songStats3, comments: comments3 } = createKugouPlayback();

// ../cocomusic/src/server/music/kugou/provider.ts
function createKugouProvider(source) {
  const client = createKugouClient(source);
  const { topArtists: artists, playlistByCollectionTime, ...catalog } = createKugouCatalog(client);
  return {
    source,
    ...catalog,
    artists,
    ...createKugouPlayback(client),
    account: createKugouAccount(client).kugouAccount,
    ...source === "kugou-lite" ? { playlistByCollectionTime } : {}
  };
}
var kugouProvider = createKugouProvider("kugou");
var kugouLiteProvider = createKugouProvider("kugou-lite");

// Bridge/worker.ts
var import_node_readline = require("node:readline");

// Bridge/bilibili.ts
var UA4 = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
var REFERER = "https://www.bilibili.com/";
var cachedBuvid = "";
async function ensureBuvid() {
  if (cachedBuvid) return cachedBuvid;
  try {
    const r = await fetch("https://api.bilibili.com/x/frontend/finger/spi", {
      headers: { "User-Agent": UA4, Referer: REFERER },
      signal: AbortSignal.timeout(6e3)
    });
    const j = await r.json().catch(() => null);
    const b3 = j?.data?.b_3, b4 = j?.data?.b_4;
    if (b3) cachedBuvid = b4 ? `buvid3=${b3}; buvid4=${b4}` : `buvid3=${b3}`;
  } catch {
  }
  return cachedBuvid;
}
function cookieHeader() {
  const c = session.get("bilibili")?.cookie || {};
  const pairs = Object.entries(c).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`);
  if (cachedBuvid && !c.buvid3) pairs.push(cachedBuvid);
  return pairs.join("; ");
}
function parseSetCookie2(resp) {
  const out = {};
  const list = resp.headers.getSetCookie?.() || [];
  for (const line of list) {
    const first = String(line).split(";")[0];
    const eq = first.indexOf("=");
    if (eq > 0) out[first.slice(0, eq).trim()] = first.slice(eq + 1).trim();
  }
  return out;
}
async function biliFetch(url, withAuth = true) {
  if (withAuth && !cachedBuvid) await ensureBuvid();
  const headers = { "User-Agent": UA4, Referer: REFERER };
  const ck = withAuth ? cookieHeader() : "";
  if (ck) headers.Cookie = ck;
  const resp = await fetch(url, { headers, signal: AbortSignal.timeout(12e3) });
  if (!resp.ok) throw Error(`\u54D4\u54E9\u54D4\u54E9\u8FD4\u56DE\u5F02\u5E38\u72B6\u6001\uFF08${resp.status}\uFF09`);
  const json = await resp.json().catch(() => null);
  if (!json) throw Error("\u54D4\u54E9\u54D4\u54E9\u8FD4\u56DE\u6570\u636E\u65E0\u6CD5\u89E3\u6790");
  return { json, resp };
}
var stripHtml = (s) => String(s || "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
var httpsUrl = (u) => {
  if (!u) return void 0;
  if (u.startsWith("//")) return "https:" + u;
  return u.replace(/^http:\/\//, "https://");
};
function parseDuration(raw) {
  if (typeof raw === "number" && raw > 0) return raw;
  const parts = String(raw || "").split(":").map(Number);
  if (parts.some(Number.isNaN)) return void 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return void 0;
}
async function fetchNav() {
  const { json } = await biliFetch("https://api.bilibili.com/x/web-interface/nav", true);
  const d = json?.data;
  if (!d?.isLogin) return null;
  return { nickname: String(d.uname || "B\u7AD9\u7528\u6237"), vipType: Number(d.vipStatus || 0), mid: String(d.mid || "") };
}
var bilibiliProvider = {
  source: "bilibili",
  account: {
    async profile() {
      const cur = session.get("bilibili");
      if (!cur?.cookie?.SESSDATA) return null;
      try {
        const nav = await fetchNav();
        if (!nav) {
          session.clear("bilibili", { expired: true });
          return null;
        }
        if (nav.mid && !cur.cookie.DedeUserID) session.updateCookie("bilibili", { DedeUserID: nav.mid });
        const profile = { nickname: nav.nickname, vipType: nav.vipType };
        session.setProfile("bilibili", profile, {});
        return profile;
      } catch {
        return cur.profile || { nickname: "B\u7AD9\u7528\u6237" };
      }
    },
    async qrCreate() {
      const { json } = await biliFetch("https://passport.bilibili.com/x/passport-login/web/qrcode/generate", false);
      const d = json?.data;
      if (!d?.qrcode_key || !d?.url) throw Error("\u65E0\u6CD5\u83B7\u53D6\u54D4\u54E9\u54D4\u54E9\u767B\u5F55\u4E8C\u7EF4\u7801");
      return { key: d.qrcode_key, url: d.url };
    },
    async qrCheck(key) {
      const { json, resp } = await biliFetch(`https://passport.bilibili.com/x/passport-login/web/qrcode/poll?qrcode_key=${encodeURIComponent(key)}`, false);
      const code = Number(json?.data?.code);
      if (code === 86101) return { status: "waiting" };
      if (code === 86090) return { status: "scanned" };
      if (code === 86038) return { status: "expired" };
      if (code === 0) {
        const cookies = parseSetCookie2(resp);
        const urlStr = String(json?.data?.url || "");
        if (urlStr) {
          try {
            const u = new URL(urlStr);
            for (const k of ["SESSDATA", "bili_jct", "DedeUserID"]) {
              const v = u.searchParams.get(k);
              if (v && !cookies[k]) cookies[k] = v;
            }
          } catch {
          }
        }
        if (!cookies.SESSDATA) throw Error("\u672A\u83B7\u53D6\u5230\u54D4\u54E9\u54D4\u54E9\u767B\u5F55\u51ED\u636E");
        session.set("bilibili", cookies, { nickname: "B\u7AD9\u7528\u6237" });
        const nav = await fetchNav().catch(() => null);
        const profile = { nickname: nav?.nickname || "B\u7AD9\u7528\u6237", vipType: nav?.vipType || 0 };
        if (nav?.mid) cookies.DedeUserID = nav.mid;
        session.set("bilibili", cookies, profile);
        return { status: "success", profile };
      }
      return { status: "waiting" };
    },
    async userPlaylists() {
      const mid = session.get("bilibili")?.cookie?.DedeUserID;
      if (!mid) throw Error("\u8BF7\u5148\u767B\u5F55\u54D4\u54E9\u54D4\u54E9\u8D26\u53F7");
      const { json } = await biliFetch(`https://api.bilibili.com/x/v3/fav/folder/created/list-all?up_mid=${encodeURIComponent(mid)}`, true);
      const list = json?.data?.list || [];
      return list.map((f) => ({
        id: String(f.id),
        source: "bilibili",
        name: String(f.title || "\u9ED8\u8BA4\u6536\u85CF\u5939"),
        cover: httpsUrl(f.cover)
      }));
    }
  },
  async featured() {
    const { json } = await biliFetch("https://api.bilibili.com/x/web-interface/ranking/v2?rid=3", true);
    const list = json?.data?.list || [];
    const tracks = list.slice(0, 24).map((v) => ({
      id: String(v.bvid),
      source: "bilibili",
      title: stripHtml(v.title),
      artist: String(v.owner?.name || "UP\u4E3B"),
      album: String(v.tname || "B\u7AD9\u97F3\u4E50\u533A"),
      cover: httpsUrl(v.pic),
      duration: parseDuration(v.duration)
    })).filter((t) => t.id && t.title);
    return { tracks, playlists: [], charts: [] };
  },
  async newReleases() {
    return this.featured();
  },
  async search(keyword, type, offset = 0, limit = 20) {
    if (type !== "song") return { items: [], hasMore: false };
    const page = Math.floor(offset / 20) + 1;
    let { json } = await biliFetch(
      `https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(keyword)}&page=${page}&tids=3`,
      true
    );
    let list = json?.data?.result || [];
    if (!list.length && page === 1) {
      const r2 = await biliFetch(
        `https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(keyword)}&page=1`,
        true
      );
      list = r2.json?.data?.result || [];
    }
    const items = list.slice(0, limit).map((v) => ({
      id: String(v.bvid),
      source: "bilibili",
      title: stripHtml(v.title),
      artist: String(v.author || "UP\u4E3B"),
      album: String(v.typename || "\u54D4\u54E9\u54D4\u54E9"),
      cover: httpsUrl(v.pic),
      duration: parseDuration(v.duration)
    })).filter((t) => t.id && t.title);
    return { items, hasMore: items.length >= 20 };
  },
  async playlistDetail(id, offset = 0, limit = 20) {
    if (id.startsWith("bvid:")) {
      const bvid = id.slice(5).split(":")[0];
      const { json: view } = await biliFetch(`https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`, true);
      const data = view?.data;
      if (!data) return { tracks: [], hasMore: false };
      const owner = String(data.owner?.name || "UP\u4E3B");
      const albumTitle = stripHtml(data.title || "B\u7AD9\u5408\u96C6");
      const cover = httpsUrl(data.pic);
      const pages = Array.isArray(data.pages) ? data.pages : [];
      if (pages.length > 1) {
        const tracks2 = pages.map((p, idx) => ({
          id: `${bvid}:${p.cid}`,
          source: "bilibili",
          title: `P${p.page || idx + 1} ${stripHtml(p.part || albumTitle)}`,
          artist: owner,
          album: albumTitle,
          cover,
          duration: Number(p.duration) || 0
        }));
        return { tracks: tracks2, hasMore: false };
      }
      const sections = data.ugc_season?.sections || [];
      const eps = sections.flatMap((sec) => Array.isArray(sec.episodes) ? sec.episodes : []);
      if (eps.length > 1) {
        const tracks2 = eps.filter((ep) => ep.bvid && ep.cid).map((ep) => ({
          id: `${ep.bvid}:${ep.cid}`,
          source: "bilibili",
          title: stripHtml(ep.title || ep.arc?.title || albumTitle),
          artist: owner,
          album: stripHtml(data.ugc_season?.title || albumTitle),
          cover: httpsUrl(ep.arc?.pic || data.pic),
          duration: Number(ep.arc?.duration || ep.page?.duration) || 0
        }));
        return { tracks: tracks2, hasMore: false };
      }
      return {
        tracks: [{
          id: data.cid ? `${bvid}:${data.cid}` : bvid,
          source: "bilibili",
          title: albumTitle,
          artist: owner,
          album: "\u54D4\u54E9\u54D4\u54E9",
          cover,
          duration: Number(data.duration) || 0
        }],
        hasMore: false
      };
    }
    const page = Math.floor(offset / 20) + 1;
    const { json } = await biliFetch(
      `https://api.bilibili.com/x/v3/fav/resource/list?media_id=${encodeURIComponent(id)}&pn=${page}&ps=20`,
      true
    );
    const medias = json?.data?.medias || [];
    const tracks = medias.filter((m) => m.bvid && m.title && m.title !== "\u5DF2\u5931\u6548\u89C6\u9891").map((m) => ({
      id: String(m.bvid),
      source: "bilibili",
      title: stripHtml(m.title),
      artist: String(m.upper?.name || "UP\u4E3B"),
      album: "B\u7AD9\u6536\u85CF\u5939",
      cover: httpsUrl(m.cover),
      duration: parseDuration(m.duration)
    }));
    return { tracks, hasMore: Boolean(json?.data?.has_more) };
  },
  async songSource(rawId) {
    const [bvid, explicitCid] = String(rawId).split(":");
    let cid = explicitCid;
    if (!cid) {
      const { json: view } = await biliFetch(`https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`, true);
      cid = view?.data?.cid ? String(view.data.cid) : "";
    }
    if (!cid) throw Error("\u672A\u627E\u5230\u8BE5\u89C6\u9891\u97F3\u9891\u4FE1\u606F");
    const { json: play } = await biliFetch(
      `https://api.bilibili.com/x/player/playurl?bvid=${encodeURIComponent(bvid)}&cid=${cid}&fnval=16&qn=80`,
      true
    );
    const audios = (play?.data?.dash?.audio || []).slice().sort((a, b2) => (b2.bandwidth || 0) - (a.bandwidth || 0));
    const rawUrl = audios[0]?.baseUrl || audios[0]?.base_url || play?.data?.durl?.[0]?.url;
    if (!rawUrl) throw Error("\u54D4\u54E9\u54D4\u54E9\u672A\u8FD4\u56DE\u53EF\u7528\u97F3\u9891\u6D41");
    return { url: String(rawUrl).replace(/^http:\/\//, "https://"), level: "exhigh" };
  },
  async lyrics() {
    return { lines: [], synced: false };
  }
};

// Bridge/kuwo.ts
var UA5 = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
var httpsUrl2 = (u) => {
  if (!u) return void 0;
  const s = String(u).trim();
  if (!s) return void 0;
  if (s.startsWith("http://")) return "https://" + s.slice(7);
  if (s.startsWith("https://")) return s;
  if (s.startsWith("//")) return "https:" + s;
  return "https://img4.kuwo.cn/star/albumcover/" + s;
};
var clean = (s) => String(s || "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
async function kwJson(url) {
  const resp = await fetch(url, { headers: { "User-Agent": UA5, Referer: "https://www.kuwo.cn/" }, signal: AbortSignal.timeout(12e3) });
  if (!resp.ok) throw Error(`\u9177\u6211\u97F3\u4E50\u8FD4\u56DE\u5F02\u5E38\u72B6\u6001\uFF08${resp.status}\uFF09`);
  const text4 = await resp.text();
  try {
    return JSON.parse(text4);
  } catch {
    const fixed = text4.replace(/'/g, '"');
    return JSON.parse(fixed);
  }
}
var kuwoProvider = {
  source: "kuwo",
  async featured() {
    const [plRes, bangRes] = await Promise.allSettled([
      kwJson("https://wapi.kuwo.cn/api/pc/classify/playlist/getRcmPlayList?pn=1&rn=15&order=hot"),
      kwJson("https://kbangserver.kuwo.cn/ksong.s?from=pc&fmt=json&pn=0&rn=24&type=bang&data=content&id=93&show_copyright_off=0&pcmp4=1&isbang=1")
    ]);
    const playlists4 = plRes.status === "fulfilled" ? (plRes.value?.data?.data || []).map((p) => ({
      id: String(p.id),
      source: "kuwo",
      name: clean(p.name),
      cover: httpsUrl2(p.img)
    })).filter((p) => p.id && p.name) : [];
    const tracks = bangRes.status === "fulfilled" ? (bangRes.value?.musiclist || []).map((m) => ({
      id: String(m.id),
      source: "kuwo",
      title: clean(m.name),
      artist: clean(m.artist),
      album: clean(m.album),
      cover: void 0,
      duration: Number(m.duration) || void 0
    })).filter((t) => t.id && t.title) : [];
    return { tracks, playlists: playlists4, charts: [] };
  },
  async newReleases() {
    return this.featured();
  },
  async search(keyword, type, offset = 0, limit = 30) {
    const pn = Math.floor(offset / limit);
    if (type === "playlist") {
      const data2 = await kwJson(`https://search.kuwo.cn/r.s?all=${encodeURIComponent(keyword)}&ft=playlist&rformat=json&encoding=utf8&rn=${limit}&pn=${pn}&client=kt&mobi=1`);
      const items2 = (data2?.abslist || []).map((p) => ({
        id: String(p.playlistid),
        source: "kuwo",
        name: clean(p.name),
        cover: httpsUrl2(p.pic)
      })).filter((p) => p.id && p.name);
      return { items: items2, hasMore: false };
    }
    if (type === "artist") {
      const data2 = await kwJson(`https://search.kuwo.cn/r.s?all=${encodeURIComponent(keyword)}&ft=artist&rformat=json&encoding=utf8&rn=4&pn=0&client=kt&mobi=1`);
      const items2 = (data2?.abslist || []).map((a) => ({
        id: String(a.ARTISTID),
        source: "kuwo",
        name: clean(a.ARTIST),
        avatar: httpsUrl2(a.hts_PICPATH || a.PICPATH),
        songCount: Number(a.SONGNUM) || void 0,
        albumCount: Number(a.ALBUMNUM) || void 0
      })).filter((a) => a.id && a.name);
      return { items: items2, hasMore: false };
    }
    const data = await kwJson(`https://search.kuwo.cn/r.s?all=${encodeURIComponent(keyword)}&ft=music&rformat=json&encoding=utf8&rn=${limit}&pn=${pn}&vipver=1&client=kt&cluster=0&strategy=2012&vermerge=1&mobi=1`);
    const items = (data?.abslist || []).map((m) => ({
      id: String(m.MUSICRID || "").replace(/^MUSIC_/, ""),
      source: "kuwo",
      title: clean(m.SONGNAME || m.NAME),
      artist: clean(m.ARTIST),
      album: clean(m.ALBUM),
      cover: httpsUrl2(m.hts_MVPIC || m.web_albumpic_short),
      duration: Number(m.DURATION) || void 0
    })).filter((t) => t.id && t.title);
    const total = Number(data?.TOTAL) || 0;
    return { items, hasMore: offset + items.length < total };
  },
  async artistSongs(id, offset = 0, limit = 50) {
    const pn = Math.floor(offset / limit);
    const data = await kwJson(`https://search.kuwo.cn/r.s?stype=artist2music&artistid=${encodeURIComponent(id)}&pn=${pn}&rn=${limit}&rformat=json&encoding=utf8&mobi=1`);
    const items = (data?.musiclist || []).map((m) => ({
      id: String(m.musicrid || m.rid || "").replace(/^MUSIC_/, ""),
      source: "kuwo",
      title: clean(m.name),
      artist: clean(m.artist),
      album: clean(m.album),
      cover: httpsUrl2(m.web_albumpic_short),
      duration: Number(m.duration) || void 0
    })).filter((t) => t.id && t.title);
    return { items, hasMore: items.length >= limit };
  },
  async playlistDetail(id, offset = 0, limit = 50) {
    const pn = Math.floor(offset / limit);
    const data = await kwJson(`https://nplserver.kuwo.cn/pl.svc?op=getlistinfo&pid=${encodeURIComponent(id)}&pn=${pn}&rn=${limit}&encode=utf8&keyset=pl2012&identity=kuwo&pcmp4=1&vipver=MUSIC_9.0.5.0_W1&newver=1`);
    const tracks = (data?.musiclist || []).map((m) => ({
      id: String(m.id),
      source: "kuwo",
      title: clean(m.name),
      artist: clean(m.artist),
      album: clean(m.album),
      duration: Number(m.duration) || void 0
    })).filter((t) => t.id && t.title);
    const total = Number(data?.total) || 0;
    return { tracks, hasMore: offset + tracks.length < total };
  },
  async songSource(rid, quality) {
    const br = quality === "lossless" ? "2000kflac" : "320kmp3";
    for (const rate of [br, "320kmp3", "128kmp3"]) {
      const resp = await fetch(
        `https://mobi.kuwo.cn/mobi.s?f=web&source=kwplayer_ar_5.1.0.0_B_jiakong_vh.apk&from=pc&type=convert_url_with_sign&br=${rate}&rid=${encodeURIComponent(rid)}`,
        { headers: { "User-Agent": UA5 }, signal: AbortSignal.timeout(1e4) }
      );
      const json = await resp.json().catch(() => null);
      const u = json?.data?.url;
      if (u && typeof u === "string" && u.startsWith("http")) {
        return { url: u.replace(/^http:\/\//, "https://"), level: rate.includes("flac") ? "lossless" : "exhigh" };
      }
    }
    throw Error("\u9177\u6211\u97F3\u4E50\u672A\u8FD4\u56DE\u53EF\u7528\u64AD\u653E\u5730\u5740");
  },
  async lyrics(rid) {
    const resp = await fetch(`https://m.kuwo.cn/newh5/singles/songinfoandlrc?musicId=${encodeURIComponent(rid)}`, {
      headers: { "User-Agent": UA5 },
      signal: AbortSignal.timeout(8e3)
    });
    const json = await resp.json().catch(() => null);
    const list = json?.data?.lrclist || [];
    return {
      lines: list.map((x) => ({ time: Number(x.time) || 0, text: clean(x.lineLyric) })).filter((x) => x.text),
      synced: list.length > 0
    };
  }
};

// Bridge/worker.ts
var providers = { netease: neteaseProvider, qq: qqProvider, kugou: kugouProvider, kuwo: kuwoProvider, bilibili: bilibiliProvider };
var tickets = /* @__PURE__ */ new Map();
var resultTracks = (tracks) => ({ tracks: tracks.filter((t) => t && t.id && t.title && t.artist != null) });
var resultPlaylists = (playlists4) => playlists4.filter((pl) => pl && pl.id && pl.name);
function parseSimpleLrcMap(raw) {
  const map = /* @__PURE__ */ new Map();
  for (const row of raw.split(/\r?\n/)) {
    const m = /^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/.exec(row.trim());
    if (!m) continue;
    const sec = Number(m[1]) * 60 + Number(m[2]);
    const txt = m[3].trim();
    if (txt) map.set(Math.round(sec * 2), txt);
  }
  return map;
}
function parseNeteaseYrc(raw, tlyric) {
  const transMap = tlyric ? parseSimpleLrcMap(tlyric) : /* @__PURE__ */ new Map();
  const out = [];
  for (const row of raw.split(/\r?\n/)) {
    const line = row.trim();
    if (!line.startsWith("[")) continue;
    const head = /^\[(\d+),(\d+)\](.*)$/.exec(line);
    if (!head) continue;
    const lineStart = Number(head[1]) / 1e3;
    const body = head[3];
    const words = [];
    const re = /\((\d+),(\d+),\d+\)([^(]*)/g;
    let m;
    let full = "";
    while ((m = re.exec(body)) !== null) {
      const wText = m[3];
      if (!wText) continue;
      words.push({ start: Number(m[1]) / 1e3, duration: Math.max(0.04, Number(m[2]) / 1e3), text: wText });
      full += wText;
    }
    const clean2 = full.trim();
    if (!clean2) continue;
    const k = Math.round(lineStart * 2);
    const translation = transMap.get(k) || transMap.get(k - 1) || transMap.get(k + 1);
    out.push({ time: lineStart, text: clean2, translation, words: words.length ? words : void 0 });
  }
  return out;
}
async function fetchNeteaseYrc(id) {
  try {
    const body = `id=${encodeURIComponent(id)}&cp=false&tv=0&lv=0&rv=0&kv=0&yv=0&ytv=0&yrv=0`;
    const res = await fetch("https://interface.music.163.com/api/song/lyric/v1", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "Cookie": "os=pc; appver=3.0.18", "User-Agent": "Mozilla/5.0" },
      body
    });
    const data = await res.json();
    const yrcRaw = data?.yrc?.lyric;
    if (typeof yrcRaw === "string" && yrcRaw.includes("(")) {
      const parsed = parseNeteaseYrc(yrcRaw, data?.tlyric?.lyric);
      if (parsed.length >= 3) return parsed;
    }
  } catch {
  }
  return null;
}
async function withoutSession(source, fn) {
  const cur = session.get(source);
  if (!cur) return fn();
  const store3 = snapshot();
  delete store3.sessions[source];
  try {
    return await fn();
  } finally {
    if (!store3.sessions[source]) store3.sessions[source] = cur;
  }
}
async function loadPublicHome(p) {
  const [rel, pls, chs] = await Promise.allSettled([
    p.newReleases?.(),
    p.playlists?.({ category: "", order: "hot", limit: 12 }),
    p.charts?.(2)
  ]);
  const relTracks = rel.status === "fulfilled" ? rel.value?.tracks || [] : [];
  const chartTracks = chs.status === "fulfilled" ? chs.value?.[0]?.entries?.map((e) => e.track) || [] : [];
  const playlists4 = pls.status === "fulfilled" ? pls.value?.items || [] : [];
  const tracks = relTracks.length ? relTracks : chartTracks;
  return { tracks, playlists: playlists4 };
}
async function loadHome(s, p) {
  let tracks = [], playlists4 = [];
  try {
    const data = await p.featured();
    const cardPlaylists = (data.recommendationCards || []).filter((c) => c.kind === "playlist" && c.id && c.title).map((c) => ({ id: String(c.id), source: s, name: c.title, cover: c.cover }));
    playlists4 = [...cardPlaylists, ...data.playlists || []];
    if (data.tracks?.length) tracks = data.tracks;
    else if (data.recommendationCards?.length) {
      const radio = data.recommendationCards.find((c) => c.kind === "radio" && c.tracks?.length);
      if (radio) tracks = radio.tracks;
    }
    if (!tracks.length && data.charts?.[0]?.entries?.length) {
      tracks = data.charts[0].entries.map((e) => e.track);
    }
  } catch {
  }
  if (!tracks.length || !playlists4.length) {
    const pub = await loadPublicHome(p).catch(() => ({ tracks: [], playlists: [] }));
    if (!tracks.length) tracks = pub.tracks;
    if (!playlists4.length) playlists4 = pub.playlists;
  }
  if (!tracks.length && !playlists4.length && session.get(s)) {
    const guest = await withoutSession(s, () => p.featured().catch(() => loadPublicHome(p))).catch(() => ({ tracks: [], playlists: [] }));
    tracks = guest.tracks?.length ? guest.tracks : guest.charts?.[0]?.entries?.map((e) => e.track) || [];
    playlists4 = guest.playlists || [];
  }
  const seenPl = /* @__PURE__ */ new Set();
  const dedupPl = resultPlaylists(playlists4).filter((pl) => {
    const k = String(pl.id);
    if (seenPl.has(k)) return false;
    seenPl.add(k);
    return true;
  });
  for (let i = dedupPl.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [dedupPl[i], dedupPl[j]] = [dedupPl[j], dedupPl[i]];
  }
  const cleanTracks = resultTracks(tracks.slice(0, 24)).tracks;
  const cleanPlaylists = dedupPl.slice(0, 15);
  if (!cleanTracks.length && !cleanPlaylists.length) fail("\u6682\u65F6\u65E0\u6CD5\u83B7\u53D6\u63A8\u8350\u5185\u5BB9\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
  return { tracks: cleanTracks, playlists: cleanPlaylists };
}
async function loadDaily(s, p) {
  try {
    const daily = await p.dailySongs();
    const clean2 = resultTracks(daily?.tracks || []);
    if (clean2.tracks.length) return clean2;
  } catch {
  }
  try {
    if (p.personalFm) {
      const fm = await p.personalFm();
      const clean2 = resultTracks(Array.isArray(fm) ? fm : []);
      if (clean2.tracks.length) return clean2;
    }
  } catch {
  }
  const home = await loadHome(s, p);
  if (home.tracks.length) return { tracks: home.tracks };
  return fail("\u6682\u65F6\u65E0\u6CD5\u83B7\u53D6\u6BCF\u65E5\u63A8\u8350\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
}
var previous = "";
function saveIfChanged() {
  const value = JSON.stringify(snapshot());
  if (value !== previous) {
    previous = value;
    process.stdout.write(JSON.stringify({ vault: Buffer.from(value).toString("base64") }) + "\n");
  }
}
var fail = (msg) => {
  throw Error(msg);
};
async function route({ source: s, op, arg = "", offset = 0, quality }) {
  if (op === "initialize") {
    if (arg) restore(JSON.parse(Buffer.from(arg, "base64").toString()));
    previous = JSON.stringify(snapshot());
    return {};
  }
  if (!providers[s]) return fail("\u5E73\u53F0\u5C1A\u672A\u63A5\u5165");
  const p = providers[s], a = p.account;
  const checkId = (kind, val) => {
    if (s === "bilibili") return /^[A-Za-z0-9_:-]{2,64}$/.test(val);
    if (s === "kuwo") return /^\d{1,20}$/.test(val);
    return validId(s, kind, val);
  };
  switch (op) {
    case "profile":
      return { profile: a ? await a.profile() : null, expired: session.takeExpired(s) };
    case "logout":
      tickets.delete(s);
      session.clear(s);
      return {};
    case "qr": {
      if (!a?.qrCreate) return fail("\u8BE5\u5E73\u53F0\u4E0D\u652F\u6301\u626B\u7801\u767B\u5F55");
      const qr = await a.qrCreate();
      tickets.set(s, qr.key);
      return { qrText: qr.url, image: qr.image?.split(",")[1] };
    }
    case "poll": {
      if (!a?.qrCheck) return { status: "expired" };
      const key = tickets.get(s);
      if (!key) return { status: "expired" };
      const response = await a.qrCheck(key);
      if (tickets.get(s) !== key) {
        if (response.status === "success") session.clear(s);
        return { status: "expired" };
      }
      if (response.status === "expired" || response.status === "success") tickets.delete(s);
      return response;
    }
    case "search": {
      if (!arg.trim() || arg.length > 180) return fail("\u8BF7\u8F93\u5165\u8F83\u77ED\u7684\u6B4C\u540D\u6216\u6B4C\u624B\u540D");
      if (offset === 0) {
        const [data2, pl, ar] = await Promise.all([
          p.search(arg, "song", 0, 30),
          p.search(arg, "playlist", 0, 10).catch(() => ({ items: [] })),
          p.search(arg, "artist", 0, 4).catch(() => ({ items: [] }))
        ]);
        const artists = (ar.items || []).filter((a2) => a2 && a2.id && a2.name).slice(0, 4);
        return { ...resultTracks(data2.items), playlists: resultPlaylists(pl.items || []).slice(0, 10), artists, more: data2.hasMore };
      }
      const data = await p.search(arg, "song", offset, 30);
      return { ...resultTracks(data.items), more: data.hasMore };
    }
    case "artist": {
      if (!p.artistSongs || !checkId("artist", arg)) return fail("\u827A\u4EBA\u6807\u8BC6\u65E0\u6548");
      const data = await p.artistSongs(arg, offset, 50);
      return { ...resultTracks(data.items || []), more: data.hasMore };
    }
    case "home":
      return await loadHome(s, p);
    case "daily":
      return p.dailySongs ? await loadDaily(s, p) : { tracks: (await loadHome(s, p)).tracks };
    case "mine":
      return { playlists: a?.userPlaylists ? await a.userPlaylists() : [] };
    case "playlist": {
      if (!checkId("playlist", arg)) return fail("\u6B4C\u5355\u6807\u8BC6\u65E0\u6548");
      const data = await p.playlistDetail(arg, offset, 50);
      return { ...resultTracks(data.tracks), more: data.hasMore };
    }
    case "play": {
      if (!checkId("song", arg)) return fail("\u66F2\u76EE\u6807\u8BC6\u65E0\u6548");
      if (s !== "kuwo" && !session.get(s)) return fail("\u8BF7\u5148\u767B\u5F55\u6B4C\u66F2\u6240\u5C5E\u5E73\u53F0");
      const media = await p.songSource(arg, quality === "lossless" ? "lossless" : "exhigh");
      if (media.trial) return fail("\u8BE5\u8D26\u53F7\u53EA\u80FD\u8BD5\u542C\uFF0C\u8BF7\u786E\u8BA4\u4F1A\u5458\u6743\u76CA\u6216\u9009\u62E9\u5176\u4ED6\u7248\u672C");
      if (s !== "kuwo" && !session.get(s)) return fail("\u767B\u5F55\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55");
      const url = new URL(media.url);
      if (url.protocol !== "https:") return fail("\u5E73\u53F0\u672A\u63D0\u4F9B\u5B89\u5168\u64AD\u653E\u5730\u5740");
      return { url: url.href, level: media.level };
    }
    case "lyrics": {
      if (!checkId("song", arg)) return fail("\u66F2\u76EE\u6807\u8BC6\u65E0\u6548");
      if (s === "netease") {
        const yrc = await fetchNeteaseYrc(arg);
        if (yrc && yrc.length) return { lyrics: yrc };
      }
      const l = await p.lyrics(arg);
      return { lyrics: (l?.lines || []).map((x) => ({ time: Number(x.time) || 0, text: String(x.text || ""), translation: x.translation ? String(x.translation) : void 0 })).filter((x) => x.text.trim()) };
    }
    case "cookies":
      return { cookies: s === "bilibili" ? session.get("bilibili")?.cookie || {} : {} };
    case "scrobble": {
      if (s !== "netease" || !session.get("netease") || !validId("netease", "song", arg)) return {};
      const secs = Math.max(15, Math.min(3600, Math.round(Number(offset) || 30)));
      await neteaseRequest("/feedback/weblog", {
        logs: JSON.stringify([{ action: "play", json: { download: 0, end: "playend", id: Number(arg), sourceId: "", time: secs, type: "song", wifi: 0 } }])
      }).catch(() => {
      });
      return {};
    }
    default:
      return fail("\u4E0D\u652F\u6301\u7684\u64CD\u4F5C");
  }
}
var rl = (0, import_node_readline.createInterface)({ input: process.stdin });
rl.on("line", async (line) => {
  let id, result;
  try {
    const msg = JSON.parse(line);
    id = msg.id;
    result = await route(msg);
  } catch (e) {
    const message = String(e.message || "");
    result = { error: /[\u4e00-\u9fff]/.test(message) && !/[=/]|https?:|[a-z0-9]{20}/i.test(message) ? message.slice(0, 90) : "\u5E73\u53F0\u6682\u65F6\u6CA1\u6709\u54CD\u5E94\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u8BD5" };
  }
  saveIfChanged();
  process.stdout.write(JSON.stringify({ id, ...result }) + "\n");
});
rl.on("close", () => process.exit(0));
