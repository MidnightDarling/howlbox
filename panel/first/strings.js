// The few words the first run itself says, in each language the panel speaks. The poem is shown as it was written.

export const TEXTS = {
  'zh-CN': {
    skip: '跳过',
    later: '先不连接',
    enter: '去听牠们',
    apps: '这台电脑上的应用',
    state: (name, on) => `${name}，${on ? '已连接' : '未连接'}`,
    replies: '读取本机的回复',
    usageHere: '读取本机的用量',
    read: { claude: { replies: '读取本机的回复和步骤' }, grok: { replies: '读取 Grok Bot 在本机的回复', usageHere: '读取 Grok Bot 在本机的用量' }, muse: { replies: '读取 Muse 的主聊天、名字和头像' } },
    places: { claude: '回复和步骤', duet: '频道回复、Project 动静', needs: '需要 Mac 应用', none: '无记录' },
    usageAsks: '通过官方工具联网查询用量',
    usagePlans: {
      hermes: {
        line: '通过 hermes 联网查询 Kimi 的用量',
      },
      muse: {
        line: '显示 Muse 的用量',
        tip: '联网，需登录 muse.ai',
      },
    },
    connect: '连接',
    disconnect: '断开',
  },
  en: {
    skip: 'Skip',
    later: 'Not now',
    enter: 'Hear them',
    apps: 'The apps on this computer',
    state: (name, on) => `${name}, ${on ? 'connected' : 'not connected'}`,
    replies: 'Read replies on this computer',
    usageHere: 'Read usage on this computer',
    read: { claude: { replies: 'Read replies and steps on this computer' }, grok: { replies: 'Read Grok Bot replies on this computer', usageHere: 'Read Grok Bot usage on this computer' }, muse: { replies: 'Read Muse\'s main chat, name and picture' } },
    places: { claude: 'Replies and steps', duet: 'Channels and Project news', needs: 'Needs its Mac app', none: 'No records' },
    usageAsks: 'Query usage online via vendor tool',
    usagePlans: {
      hermes: {
        line: 'Query Kimi usage online via hermes',
      },
      muse: {
        line: 'Show Muse usage',
        tip: 'Online, requires a muse.ai sign-in',
      },
    },
    connect: 'Connect',
    disconnect: 'Disconnect',
  },
  de: {
    skip: 'Überspringen',
    later: 'Jetzt nicht',
    enter: 'Ihnen zuhören',
    apps: 'Die Apps auf diesem Computer',
    state: (name, on) => `${name}, ${on ? 'verbunden' : 'nicht verbunden'}`,
    replies: 'Lokale Antworten lesen',
    usageHere: 'Lokale Nutzung lesen',
    read: { claude: { replies: 'Lokale Antworten und Schritte lesen' }, grok: { replies: 'Lokale Antworten von Grok Bot lesen', usageHere: 'Lokale Nutzung von Grok Bot lesen' }, muse: { replies: 'Hauptchat, Namen und Bild von Muse lesen' } },
    places: { claude: 'Antworten und Schritte', duet: 'Kanäle, Neues in Projekten', needs: 'Benötigt die Mac-App', none: 'Keine Daten' },
    usageAsks: 'Nutzung online über Anbieter-Tool abfragen',
    usagePlans: {
      hermes: {
        line: 'Kimi-Nutzung online über hermes abfragen',
      },
      muse: {
        line: 'Muse-Nutzung anzeigen',
        tip: 'Online, erfordert Anmeldung bei muse.ai',
      },
    },
    connect: 'Verbinden',
    disconnect: 'Trennen',
  },
};

export const textsFor = (language) => TEXTS[language] ?? TEXTS.en;
