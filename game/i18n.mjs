// Tiny bilingual layer: all UI strings live here, level copy lives in the JSON
// (`*_en` fields). Switching language never reloads the page or resets a level.
const STORE = 'sendhome-lang';
let lang = 'zh';
try { if (localStorage.getItem(STORE) === 'en') lang = 'en'; } catch {}
// ?lang=en / ?lang=zh is handy for screenshots and sharing a language directly.
try {
  const query = new URLSearchParams(location.search).get('lang');
  if (query === 'en' || query === 'zh') { lang = query; localStorage.setItem(STORE, lang); }
} catch {}
export const getLang = () => lang;
export function setLang(next) {
  lang = next === 'en' ? 'en' : 'zh';
  try { localStorage.setItem(STORE, lang); } catch {}
}
const DICT = {
  'legend.grid': ['▧ 1 格 = 36 px', '▧ 1 tile = 36 px'],
  'legend.platform': ['绿色边缘 = 可落脚平台', 'Green edge = can stand on'],
  'legend.mechanism': ['同色道具 = 同一组机关', 'Same colour = same mechanism'],
  'legend.goal': ['发光门 = 集合点', 'Glowing door = checkpoint'],
  'touch.left': ['向左', 'Move left'],
  'touch.right': ['向右', 'Move right'],
  'touch.jump': ['跳跃 ↑', 'Jump ↑'],
  'touch.more': ['更多', 'More'],
  'touch.controls': ['触屏操作', 'Touch controls'],
  'touch.fish': ['切换伙伴', 'Choose a fish'],
  'touch.dash': ['冲刺', 'Dash'],
  'picker.label': ['选择关卡', 'Level'],
  'lan.toggle': ['局域网联机', 'LAN co-op'],
  'lan.title': ['局域网房间', 'LAN room'],
  'lan.instructions': [
    '所有人打开同一个游戏地址；加入者只需输入房主给的密码，角色自动分配。',
    'Open the same game address. Enter the host’s room password to join; roles are assigned automatically.'
  ],
  'lan.createLabel': ['创建房间密码', 'Create room password'],
  'lan.create': ['创建房间（鱼 A）', 'Create room (Fish A)'],
  'lan.createPlaceholder': ['至少 4 个字符', 'At least 4 characters'],
  'lan.joinLabel': ['加入密码', 'Join password'],
  'lan.joinPlaceholder': ['输入房主给的密码', 'Enter the host’s password'],
  'lan.join': ['输入密码加入', 'Join with password'],
  'lan.notConnected': ['未联机', 'Not connected'],
  'lan.inRoom': ['已加入房间 · {fish}', 'In room · {fish}'],
  'lan.hostCreated': ['房间已创建，等待鱼 B、鱼 C 加入', 'Room created; waiting for Fish B and Fish C'],
  'lan.changingLevel': ['正在为房间切换关卡…', 'Changing levels for the room…'],
  'lan.updateRequired': ['当前房间运行在旧版服务上，请使用更新后的联机入口。', 'This room is running on an older server. Open the updated LAN game link.'],
  'lan.storageRequired': ['浏览器无法保存房间信息，无法自动换关。', 'Allow this tab to store session data to switch levels.'],
  'lan.joined': ['已加入房间，正在同步游戏', 'Joined room; syncing game'],
  'lan.roomStatus': ['房间运行中 · 已加入 {n}/3 位玩家', 'Room running · {n}/3 players joined'],
  'lan.disconnected': ['联机中断：{error}', 'Connection lost: {error}'],
  'lang.label': ['切换语言 / Switch language', '切换语言 / Switch language'],
  'aside.partners': ['三位伙伴', 'Three fish'],
  'aside.progress': ['集合进度', 'Progress'],
  'sound.on': ['音效：开', 'Sound: on'],
  'sound.off': ['音效：关', 'Sound: off'],
  'controls.help': [
    'A / D 或 ← → 移动<br>W / 空格 / ↑ 跳跃<br>1 / 2 / 3、Tab 或点击小鱼切换<br>Shift 冲刺 · Esc 暂停 · 长按 R 重置',
    'A / D or ← → move<br>W / Space / ↑ jump<br>1 / 2 / 3, Tab or click a fish to switch<br>Shift dash · Esc pause · hold R reset'
  ],
  'stat.checkpoint': ['检查点', 'Checkpoint'],
  'stat.time': ['用时', 'Time'],
  'stat.support': ['脚下', 'Standing on'],
  'stat.load': ['背上总重量', 'Carried weight'],
  'stat.speed': ['移动速度比例', 'Speed'],
  'stat.levels': ['已完成关卡', 'Levels cleared'],
  'action.pause': ['暂停', 'Pause'],
  'action.resume': ['继续', 'Resume'],
  'action.reset': ['重新开始', 'Restart'],
  'fullscreen.enter': ['全屏', 'Fullscreen'],
  'fullscreen.exit': ['退出全屏', 'Exit fullscreen'],
  'level.next': ['下一关：{title}', 'Next level: {title}'],
  'level.last': ['已是最后一关', 'This is the final level'],
  'level.sandbox': ['机关测试场没有下一关', 'The sandbox has no next level'],
  'footer.art': ['角色与场景美术取自设计稿（game/art）· 所有关卡共享角色与机关规则 · ', 'Art comes from the design sheets (game/art) · every level shares the same rules · '],
  'footer.link': ['机关测试关', 'Mechanics test'],
  'game.complete': ['全员集合，关卡完成', 'All together — level clear'],
  'game.completeSub': ['三位伙伴已集合 · 用时 {time} 秒', 'All three fish met · {time}s'],
  'game.paused': ['已暂停', 'Paused'],
  'game.pausedSub': ['按 Esc 或点击继续', 'Press Esc or click to resume'],
  'chip.plateDoor': ['压板门', 'Plate door'],
  'chip.platformRetracted': ['踏板已收起', 'Platform retracted'],
  'chip.keyDoor': ['钥匙门', 'Key door'],
  'chip.breakDoor': ['撞击门', 'Break door'],
  'chip.box': ['箱子', 'Crate'],
  'chip.key': ['钥匙', 'Key'],
  'chip.balloonKey': ['气球钥匙', 'Balloon key'],
  'goal.count': ['集合点 {n}/3', 'Checkpoint {n}/3'],
  'current.chip': ['{dir} 水流 · 总重 ≥ {min}', '{dir} Current · weight ≥ {min}'],
  'msg.currentStrong': [
    '水流太强：当前总重 {weight}，至少需要 {min} 才能站稳。让重鱼驮着轻鱼一起过。',
    'Current too strong: your group weighs {weight}, need {min} to hold. Carry a light fish on a heavy one.'
  ],
  'msg.currentHeld': ['重量足够，稳住了水流。', 'Heavy enough — holding steady in the current.'],
  'msg.levelComplete': ['{title}完成！三条鱼已在检查点集合。', '{title} cleared! All three fish have reached the checkpoint.'],
  'support.platform': ['平台', 'ground'],
  'support.air': ['空中', 'in the air'],
  'support.start': ['起点平台', 'start platform'],
  'support.spawn': ['出生点', 'spawn'],
  'support.swing': ['秋千', 'swing'],
  'support.plank': ['配重木板', 'counterweight plank'],
  'support.seesaw': ['跷跷板', 'seesaw'],
  'support.crateTower': ['箱塔', 'Crate tower'],
  'support.platePlatform': ['伸出踏板', 'extendable platform']
};
export function t(key, vars) {
  const row = DICT[key];
  if (!row) return key;
  let out = row[lang === 'en' ? 1 : 0];
  if (vars) for (const [name, value] of Object.entries(vars)) out = out.replaceAll(`{${name}}`, String(value));
  return out;
}
export function applyStatic(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(el => { el.innerHTML = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
}
export const levelText = (level, key) => (lang === 'en' && level && level[`${key}_en`]) || (level ? level[key] : '');
export const catalogTitle = entry => (lang === 'en' && entry.title_en) || entry.title;
export const labelText = label => (lang === 'en' && label.text_en) || label.text;
export const fishName = id => (lang === 'en' ? `Fish ${'ABC'[id]}` : `鱼 ${'ABC'[id]}`);
export const fishMeta = spec => lang === 'en'
  ? `${spec.width / 36}×${spec.height / 36} tiles · weight ${spec.weight} · speed ${spec.speed}`
  : `${spec.width / 36}×${spec.height / 36} 格 · 重 ${spec.weight} · 速 ${spec.speed}`;
export function supportText(text, level) {
  if (lang === 'zh' || !text) return text;
  const platform = (level?.platforms || []).find(p => p.label === text && p.label_en);
  if (platform) return platform.label_en;
  if (text === '平台') return t('support.platform');
  if (text === '空中') return t('support.air');
  if (text === '起点平台') return t('support.start');
  if (text === '出生点') return t('support.spawn');
  if (text === '秋千') return t('support.swing');
  if (text === '配重木板') return t('support.plank');
  if (text === '跷跷板') return t('support.seesaw');
  if (text === '箱塔') return t('support.crateTower');
  if (text === '伸出踏板') return t('support.platePlatform');
  const fish = /^鱼 ([ABC])$/.exec(text);
  return fish ? `Fish ${fish[1]}` : text;
}
export function translateMessage(message, level) {
  if (lang === 'zh' || !message) return message;
  if (level && message === level.help) return levelText(level, 'help');
  if (level && message === `${level.title}完成！三条鱼已在检查点集合。`) {
    return t('msg.levelComplete', { title: levelText(level, 'title') });
  }
  if (message === '重量足够，稳住了水流。') return t('msg.currentHeld');
  const current = /^水流太强：当前总重 (\d+)，至少需要 (\d+)/.exec(message);
  if (current) return t('msg.currentStrong', { weight: current[1], min: current[2] });
  return message;
}
