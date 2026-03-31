export type Poi = {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  city?: string;
  tags: string[];
  parking?: boolean;
  night_view?: boolean;
  quiet_level?: number;
  weather_fit?: string[];
  rating?: number;
  source?: string;
};

export const MOCK_POIS: Poi[] = [
  {
    id: "bund-river-1",
    name: "江边夜景停车点",
    address: "示例地址：江边路 1 号",
    latitude: 31.2401,
    longitude: 121.4906,
    city: "上海",
    tags: ["夜景", "停车", "安静"],
    parking: true,
    night_view: true,
    quiet_level: 4,
    weather_fit: ["晴", "多云", "阴"],
    rating: 4.8,
    source: "mock",
  },
  {
    id: "mount-view-1",
    name: "山顶观景台",
    address: "示例地址：观景路 88 号",
    latitude: 31.1802,
    longitude: 121.4308,
    city: "上海",
    tags: ["夜景", "风景", "适合听歌"],
    parking: true,
    night_view: true,
    quiet_level: 3,
    weather_fit: ["晴", "多云"],
    rating: 4.7,
    source: "mock",
  },
  {
    id: "lake-quiet-1",
    name: "湖边静谧停车区",
    address: "示例地址：湖滨路 20 号",
    latitude: 31.2709,
    longitude: 121.4102,
    city: "上海",
    tags: ["安静", "停车", "散步"],
    parking: true,
    night_view: false,
    quiet_level: 5,
    weather_fit: ["晴", "阴", "小雨"],
    rating: 4.6,
    source: "mock",
  },
  {
    id: "city-night-1",
    name: "城市夜景观景点",
    address: "示例地址：城市大道 66 号",
    latitude: 31.2205,
    longitude: 121.4702,
    city: "上海",
    tags: ["夜景", "拍照", "人少"],
    parking: false,
    night_view: true,
    quiet_level: 3,
    weather_fit: ["晴", "多云"],
    rating: 4.5,
    source: "mock",
  },
  {
    id: "coffee-stop-1",
    name: "深夜咖啡停车点",
    address: "示例地址：南路 18 号",
    latitude: 31.2138,
    longitude: 121.4466,
    city: "上海",
    tags: ["停车", "喝东西", "适合听歌"],
    parking: true,
    night_view: false,
    quiet_level: 4,
    weather_fit: ["晴", "阴", "小雨"],
    rating: 4.4,
    source: "mock",
  },
  {
    id: "riverside-drive-1",
    name: "滨江兜风路线入口",
    address: "示例地址：滨江大道 100 号",
    latitude: 31.2353,
    longitude: 121.5128,
    city: "上海",
    tags: ["夜景", "兜风", "适合听歌"],
    parking: true,
    night_view: true,
    quiet_level: 2,
    weather_fit: ["晴", "多云"],
    rating: 4.9,
    source: "mock",
  },
];
