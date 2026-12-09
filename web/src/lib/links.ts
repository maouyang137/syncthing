/* Syncthing 官方链接：帮助页、关于对话框、使用报告等处共用 */
export const HELP_LINKS = {
  home: 'https://syncthing.net/',
  docs: 'https://docs.syncthing.net/',
  forum: 'https://forum.syncthing.net/',
  changelog: 'https://github.com/syncthing/syncthing/releases',
  bugs: 'https://github.com/syncthing/syncthing/issues',
  source: 'https://github.com/syncthing/syncthing',
  stats: 'https://data.syncthing.net/',
  license: 'https://www.mozilla.org/MPL/2.0/',
} as const

export type HelpLinkKind = keyof typeof HELP_LINKS
