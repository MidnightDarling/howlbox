// The few words of the installer. Each of the two keys says what a press on it does, to whoever has the page read out, and
// where the app could not be installed one line says why. The folder's name is here because the system tells a packaged app
// that carries no languages of its own only the English one. The names of the reasons are those of panel_place.py.

export const TEXTS = {
  'zh-CN': {
    install: '安装 Howlbox',
    open: '打开 Howlbox',
    folder: '应用程序',
    newer: (version) => `已有较新的版本 ${version}`,
    other: '「应用程序」里有另一个同名应用',
    running: 'Howlbox 正在运行',
    kept: '无法写入「应用程序」',
    stuck: '安装未完成',
  },
  'zh-TW': {
    install: '安裝 Howlbox',
    open: '打開 Howlbox',
    folder: '應用程式',
    newer: (version) => `已有較新的版本 ${version}`,
    other: '「應用程式」裡有另一個同名 App',
    running: 'Howlbox 正在執行',
    kept: '無法寫入「應用程式」',
    stuck: '安裝未完成',
  },
  en: {
    install: 'Install Howlbox',
    open: 'Open Howlbox',
    folder: 'Applications',
    newer: (version) => `A newer version is installed: ${version}`,
    other: 'Another app in Applications has this name',
    running: 'Howlbox is running',
    kept: 'Applications can’t be written to',
    stuck: 'Installation didn’t finish',
  },
  de: {
    install: 'Howlbox installieren',
    open: 'Howlbox öffnen',
    folder: 'Programme',
    newer: (version) => `Neuere Version installiert: ${version}`,
    other: 'In „Programme“ liegt eine andere App dieses Namens',
    running: 'Howlbox läuft gerade',
    kept: '„Programme“ ist schreibgeschützt',
    stuck: 'Installation nicht abgeschlossen',
  },
};

/** Why the app could not be installed, in a line. A reason that has no line of its own is told as not written. */
export function reason(text, { why, version }) {
  if (why === 'newer') return text.newer(version);
  return text[['other', 'running', 'stuck'].includes(why) ? why : 'kept'];
}
