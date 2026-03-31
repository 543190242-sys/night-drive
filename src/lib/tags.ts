const keywordTagMap: Array<{ keywords: string[]; tag: string }> = [
  { keywords: ["安静", "静", "人少"], tag: "安静" },
  { keywords: ["夜景", "灯光", "江边", "河边"], tag: "夜景" },
  { keywords: ["停车", "停"], tag: "停车" },
  { keywords: ["听歌", "音乐"], tag: "适合听歌" },
  { keywords: ["散步", "走走"], tag: "散步" },
  { keywords: ["兜风", "开车", "路线"], tag: "兜风" },
  { keywords: ["咖啡", "喝东西", "饮料"], tag: "喝东西" },
];

export function inferTagsFromMessage(message: string) {
  const tags = new Set<string>();
  const normalized = message.trim();
  for (const item of keywordTagMap) {
    if (item.keywords.some((k) => normalized.includes(k))) tags.add(item.tag);
  }
  return Array.from(tags);
}
