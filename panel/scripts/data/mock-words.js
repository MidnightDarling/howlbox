// The words of the made-up data, once for each language the panel speaks. `mock.js` holds what
// they have in common: who spoke, when, and whether it was read.
//
// replies: by reply id, [title, first words, the whole reply]
// arrivals: in the order they arrive, [title, first words]; a bot's reply is titled with its name
// bots, routes, folders: the names and labels the made-up data needs

const zh = {
  replies: {
    c1: ['平台层重构', '两条分支已经接到最新提交上，63 个测试通过。',
      '两条分支已经接到最新提交上，63 个测试通过。Windows 上还没有跑过，等对方确认。'],
    c1b: ['平台层重构', '托盘图标换成了菜单栏图标，深色和浅色下都看得清。'],
    c1c: ['平台层重构', '先把和窗口无关的部分拆出来了，一共七个模块。'],
    c2: ['引导界面效果图', '标志改成由字符组成，点亮时逐行打印成实心。',
      '标志改成由字符组成，点亮时逐行打印成实心。连接时字符会向外荡开一圈，应用的名字在按钮上一格一格解码出来。'],
    c3: ['额度调研', 'Claude 的额度在本机就能读到，另外两家还在核实。'],
    d1: ['garden-diary', '番茄可以移栽了，今晚不会降温。'],
    d2: ['Atlas', ''],
    d3: ['weekend-trips', '两条路线都查好了，第二条少走一段回头路。'],
    d4: ['reading-notes', '这一章的要点整理成了五条。'],
    g1: ['审查合并请求', '没有发现阻塞问题，有两处建议。',
      '没有发现阻塞问题，有两处建议：一处测试在 Windows 上会因为路径分隔符失败，一处注释和代码对不上。'],
    g2: ['构建脚本', '打包步骤整理成了一条命令。'],
    a1: ['表结构检查', '六张表都对得上，没有缺列。'],
    a2: ['接口草图', '画了三种方案，推荐第二种。'],
    h1: ['每日简报', '今天有三条值得看的更新。'],
    h2: ['文案初稿', '写了两个版本，第二个更短。'],
    x1: [null, '第三章读完了，摘了五句想留着的话。'],
    x2: [null, '周六上午的车还有票，要不要先订上？'],
    m1: ['小饼干', '牙医改到周四下午三点了，日历也一起改好了。'],
  },
  arrivals: [
    ['接口文档', '补全了三个缺失的示例。'],
    ['标题备选', '给了五个标题，标出了最顺口的一个。'],
    ['主面板效果图', '折叠有了过渡，点击有了反馈。'],
    ['迁移脚本', '先在副本上跑了一遍，没有报错。'],
    ['晚间简报', '两条新闻，一条提醒。'],
    [null, '订好了，周六 9:12 发车，靠窗。'],
  ],
  bots: { reader: '读书搭子', planner: '行程管家' },
  folders: { garden: '生活', trips: '生活' },
  routes: { scout: 'Codex · 订阅', muse: 'OpenRouter · API' },
};

const tw = {
  replies: {
    c1: ['平台層重構', '兩個分支已經接到最新的提交上，63 個測試通過。',
      '兩個分支已經接到最新的提交上，63 個測試通過。Windows 上還沒有跑過，等對方確認。'],
    c1b: ['平台層重構', '系統匣圖示換成了選單列圖示，深色和淺色下都看得清楚。'],
    c1c: ['平台層重構', '先把和視窗無關的部分拆出來了，一共七個模組。'],
    c2: ['引導介面設計稿', '標誌改成由字元組成，點亮時逐行印成實心。',
      '標誌改成由字元組成，點亮時逐行印成實心。連接時字元會向外盪開一圈，App 的名字在按鈕上一格一格解碼出來。'],
    c3: ['額度調查', 'Claude 的額度在本機就能讀到，另外兩家還在確認。'],
    d1: ['garden-diary', '番茄可以搬到戶外了，今晚不會變冷。'],
    d2: ['Atlas', ''],
    d3: ['weekend-trips', '兩條路線都查好了，第二條少走一段回頭路。'],
    d4: ['reading-notes', '這一章的重點整理成五點了。'],
    g1: ['審查合併請求', '沒有發現會卡住的問題，有兩個建議。',
      '沒有發現會卡住的問題，有兩個建議：一個測試在 Windows 上會因為路徑分隔符號失敗，一處註解和程式碼對不上。'],
    g2: ['建置腳本', '打包步驟整理成一個指令了。'],
    a1: ['資料表結構檢查', '六張表都對得上，沒有缺欄位。'],
    a2: ['介面草圖', '畫了三種方案，推薦第二種。'],
    h1: ['每日摘要', '今天有三則值得看的更新。'],
    h2: ['文案初稿', '寫了兩個版本，第二個比較短。'],
    x1: [null, '第三章讀完了，摘了五句想留著的話。'],
    x2: [null, '週六上午的車還有票，要不要先訂？'],
    m1: ['小餅乾', '牙醫改到週四下午三點了，行事曆也一起改好了。'],
  },
  arrivals: [
    ['API 文件', '補齊了三個缺少的範例。'],
    ['備選標題', '給了五個標題，標出最順口的一個。'],
    ['主面板設計稿', '摺疊有了過場，按下去也有反應了。'],
    ['遷移腳本', '先在副本上跑了一遍，沒有錯誤。'],
    ['晚間摘要', '兩則新聞，一則提醒。'],
    [null, '訂好了，週六 9:12 發車，靠窗。'],
  ],
  bots: { reader: '讀書夥伴', planner: '行程管家' },
  folders: { garden: '生活', trips: '生活' },
  routes: { scout: 'Codex · 訂閱', muse: 'OpenRouter · API' },
};

const en = {
  replies: {
    c1: ['Platform layer refactor', 'Both branches are on the latest commit now, and 63 tests pass.',
      'Both branches are on the latest commit now, and 63 tests pass. It has not run on Windows yet; waiting for the other side to confirm.'],
    c1b: ['Platform layer refactor', 'The tray icon is a menu bar icon now, clear in dark and in light.'],
    c1c: ['Platform layer refactor', 'Pulled out what has nothing to do with the window first: seven modules.'],
    c2: ['Onboarding mock-up', 'The marks are made of characters now and print solid line by line when they light.',
      'The marks are made of characters now and print solid line by line when they light. When an app connects, the characters ripple outward once, and its name decodes on the key cell by cell.'],
    c3: ['Usage research', 'Claude’s usage can be read on this computer; the other two are still being checked.'],
    d1: ['garden-diary', 'The tomatoes can go outside; it stays warm tonight.'],
    d2: ['Atlas', ''],
    d3: ['weekend-trips', 'Looked up both routes; the second one doubles back less.'],
    d4: ['reading-notes', 'Five points from this chapter.'],
    g1: ['Pull request review', 'No blockers, two suggestions.',
      'No blockers, two suggestions: one test will fail on Windows because of the path separator, and one comment does not match the code.'],
    g2: ['Build script', 'The packaging steps are one command now.'],
    a1: ['Schema check', 'All six tables match, no column missing.'],
    a2: ['Interface sketches', 'Drew three options and recommend the second.'],
    h1: ['Daily briefing', 'Three updates worth reading today.'],
    h2: ['Copy draft', 'Wrote two versions; the second is shorter.'],
    x1: [null, 'Finished chapter three and kept five lines worth keeping.'],
    x2: [null, 'There are still seats on Saturday morning’s train. Shall I book?'],
    m1: ['Biscuit', 'The dentist is on Thursday at three now, and so is your calendar.'],
  },
  arrivals: [
    ['API docs', 'Filled in three missing examples.'],
    ['Title options', 'Five titles, with the one that reads best marked.'],
    ['Main panel mock-up', 'Folding has a transition, clicks have feedback.'],
    ['Migration script', 'Ran it on a copy first: no errors.'],
    ['Evening briefing', 'Two news items, one reminder.'],
    [null, 'Booked: Saturday 9:12, window seat.'],
  ],
  bots: { reader: 'Reading buddy', planner: 'Trip planner' },
  folders: { garden: 'Home', trips: 'Home' },
  routes: { scout: 'Codex · subscription', muse: 'OpenRouter · API' },
};

const de = {
  replies: {
    c1: ['Umbau der Plattformschicht', 'Beide Branches stehen jetzt auf dem neuesten Commit, 63 Tests bestehen.',
      'Beide Branches stehen jetzt auf dem neuesten Commit, 63 Tests bestehen. Unter Windows lief es noch nicht; wir warten auf die Bestätigung der Gegenseite.'],
    c1b: ['Umbau der Plattformschicht', 'Aus dem Tray-Symbol ist ein Symbol in der Menüleiste geworden, hell wie dunkel gut zu erkennen.'],
    c1c: ['Umbau der Plattformschicht', 'Zuerst alles herausgelöst, was nichts mit dem Fenster zu tun hat: sieben Module.'],
    c2: ['Entwurf der Einrichtung', 'Die Marken bestehen jetzt aus Zeichen und drucken sich beim Aufleuchten Zeile für Zeile voll.',
      'Die Marken bestehen jetzt aus Zeichen und drucken sich beim Aufleuchten Zeile für Zeile voll. Beim Verbinden laufen die Zeichen einmal nach außen, und der Name der App entschlüsselt sich Feld für Feld auf der Taste.'],
    c3: ['Recherche zur Nutzung', 'Die Nutzung von Claude lässt sich auf diesem Computer lesen; die beiden anderen werden noch geprüft.'],
    d1: ['garden-diary', 'Die Tomaten können raus, heute Nacht bleibt es warm.'],
    d2: ['Atlas', ''],
    d3: ['weekend-trips', 'Beide Routen sind geprüft; die zweite hat weniger Umweg.'],
    d4: ['reading-notes', 'Fünf Punkte aus diesem Kapitel.'],
    g1: ['Review des Pull Requests', 'Keine Blocker, zwei Vorschläge.',
      'Keine Blocker, zwei Vorschläge: Ein Test scheitert unter Windows am Pfadtrenner, und ein Kommentar passt nicht zum Code.'],
    g2: ['Build-Skript', 'Die Schritte zum Paketieren sind jetzt ein einziger Befehl.'],
    a1: ['Schema-Prüfung', 'Alle sechs Tabellen stimmen, keine Spalte fehlt.'],
    a2: ['Skizzen der Schnittstelle', 'Drei Varianten gezeichnet, die zweite empfehle ich.'],
    h1: ['Tagesüberblick', 'Heute drei lesenswerte Neuigkeiten.'],
    h2: ['Textentwurf', 'Zwei Fassungen geschrieben, die zweite ist kürzer.'],
    x1: [null, 'Kapitel drei gelesen und fünf Sätze notiert, die ich behalten möchte.'],
    x2: [null, 'Für den Zug am Samstagmorgen gibt es noch Plätze. Soll ich buchen?'],
    m1: ['Keks', 'Der Zahnarzt ist jetzt am Donnerstag um drei, im Kalender steht es auch schon.'],
  },
  arrivals: [
    ['API-Dokumentation', 'Drei fehlende Beispiele ergänzt.'],
    ['Titelvorschläge', 'Fünf Titel, der eingängigste ist markiert.'],
    ['Entwurf des Hauptpanels', 'Das Einklappen hat einen Übergang, Klicks geben Rückmeldung.'],
    ['Migrationsskript', 'Zuerst auf einer Kopie ausgeführt: keine Fehler.'],
    ['Abendüberblick', 'Zwei Nachrichten, eine Erinnerung.'],
    [null, 'Gebucht: Samstag 9:12 Uhr, Fensterplatz.'],
  ],
  bots: { reader: 'Lesefreund', planner: 'Reiseplaner' },
  folders: { garden: 'Zuhause', trips: 'Zuhause' },
  routes: { scout: 'Codex · Abo', muse: 'OpenRouter · API' },
};

/** The made-up data was written in Chinese first, and that is what it speaks when no language is asked for. */
export const FIRST = 'zh-CN';

export const WORDS = { 'zh-CN': zh, 'zh-TW': tw, en, de };
