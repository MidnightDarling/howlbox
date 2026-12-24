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
  'zh-TW': {
    skip: '略過',
    later: '先不連接',
    enter: '去聽它們',
    apps: '這台電腦上的 App',
    state: (name, on) => `${name}，${on ? '已連接' : '未連接'}`,
    replies: '讀它留在這台電腦上的回覆',
    repliesTip: '只在這台電腦上讀。不上傳，也不碰它的登入資訊。',
    usageHere: '讀它記在這台電腦上的用量',
    usageHereTip: '同樣只讀本機的紀錄，不連網。',
    read: { claude: { replies: '讀它留在這台電腦上的回覆和步驟' }, grok: { replies: '讀 Grok Bot 留在這台電腦上的回覆', usageHere: '讀 Grok Bot 記在這台電腦上的用量' } },
    usageAsks: '向原廠的工具詢問用量',
    usageAsksTip: '這一項會連網：由原廠的工具去問，面板每次啟動、收到新回覆、你來看用量頁或按重新整理時問一次，平時大約每五分鐘一次。沒勾選就不會問；中斷 App 連接時，這項許可也會一起收回。',
    usagePlans: {
      hermes: {
        line: '請 hermes 去問 Kimi 方案的用量',
        tip: '這一項會連網：hermes 用它自己存著的金鑰去問 Kimi。問到的是整個方案的用量，和你共用這個方案的人也算在內。面板每次啟動、收到新回覆、你來看用量頁或按重新整理時問一次，平時大約每五分鐘一次。沒勾選就不會問；中斷 App 連接時，這項許可也會一起收回。',
      },
    },
    connect: '連接',
    disconnect: '中斷連接',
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
