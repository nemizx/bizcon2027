export interface IndiaStateBoundary {
  name: string;
  code: string;
  center: [number, number]; // [lng, lat]
  polygon: [number, number][]; // [lng, lat][] simplified boundary coordinates
}

export interface IndiaCityCentroid {
  city: string;
  state: string;
  lat: number;
  lng: number;
}

export const INDIAN_STATES_LIST: string[] = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
];

export const INDUSTRIES_LIST: string[] = [
  'Manufacturing & Heavy Engineering',
  'Information Technology & SaaS',
  'Textiles, Apparel & Garments',
  'Real Estate & Infrastructure',
  'Banking, Finance & FinTech',
  'Agro-Processing & Food Industry',
  'Pharmaceuticals & Healthcare',
  'Automotive & EV Components',
  'Chemicals, Plastics & Packaging',
  'Renewable Energy & Cleantech',
  'Retail, FMCG & Distribution',
  'Logistics & Supply Chain',
  'Education, EdTech & Student',
  'Gems, Jewellery & Handicrafts',
  'Professional Services & Consulting',
];

export const INDIA_CITIES_DIRECTORY: IndiaCityCentroid[] = [
  // Maharashtra
  { city: 'Pune', state: 'Maharashtra', lat: 18.5204, lng: 73.8567 },
  { city: 'Mumbai', state: 'Maharashtra', lat: 19.0760, lng: 72.8777 },
  { city: 'Nagpur', state: 'Maharashtra', lat: 21.1458, lng: 79.0882 },
  { city: 'Nashik', state: 'Maharashtra', lat: 19.9975, lng: 73.7898 },
  { city: 'Chhatrapati Sambhajinagar (Aurangabad)', state: 'Maharashtra', lat: 19.8762, lng: 75.3433 },
  { city: 'Kolhapur', state: 'Maharashtra', lat: 16.7050, lng: 74.2433 },
  { city: 'Solapur', state: 'Maharashtra', lat: 17.6599, lng: 75.9064 },
  { city: 'Amravati', state: 'Maharashtra', lat: 20.9320, lng: 77.7523 },
  { city: 'Akola', state: 'Maharashtra', lat: 20.7002, lng: 77.0082 },
  { city: 'Jalgaon', state: 'Maharashtra', lat: 21.0077, lng: 75.5626 },
  { city: 'Sangli', state: 'Maharashtra', lat: 16.8524, lng: 74.5815 },
  { city: 'Latur', state: 'Maharashtra', lat: 18.4088, lng: 76.5604 },
  { city: 'Ichalkaranji', state: 'Maharashtra', lat: 16.6915, lng: 74.4605 },
  { city: 'Ahmednagar', state: 'Maharashtra', lat: 19.0948, lng: 74.7480 },
  { city: 'Thane', state: 'Maharashtra', lat: 19.2183, lng: 72.9781 },
  { city: 'Navi Mumbai', state: 'Maharashtra', lat: 19.0330, lng: 73.0297 },
  // Rajasthan
  { city: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lng: 75.7873 },
  { city: 'Jodhpur', state: 'Rajasthan', lat: 26.2389, lng: 73.0243 },
  { city: 'Udaipur', state: 'Rajasthan', lat: 24.5854, lng: 73.7125 },
  { city: 'Kota', state: 'Rajasthan', lat: 25.2138, lng: 75.8648 },
  { city: 'Bikaner', state: 'Rajasthan', lat: 28.0229, lng: 73.3119 },
  { city: 'Bhilwara', state: 'Rajasthan', lat: 25.3407, lng: 74.6313 },
  { city: 'Ajmer', state: 'Rajasthan', lat: 26.4499, lng: 74.6399 },
  { city: 'Kishangarh', state: 'Rajasthan', lat: 26.5867, lng: 74.8542 },
  // Gujarat
  { city: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lng: 72.5714 },
  { city: 'Surat', state: 'Gujarat', lat: 21.1702, lng: 72.8311 },
  { city: 'Vadodara', state: 'Gujarat', lat: 22.3072, lng: 73.1812 },
  { city: 'Rajkot', state: 'Gujarat', lat: 22.3039, lng: 70.8022 },
  { city: 'Vapi', state: 'Gujarat', lat: 20.3893, lng: 72.9106 },
  { city: 'Gandhinagar', state: 'Gujarat', lat: 23.2156, lng: 72.6369 },
  { city: 'Jamnagar', state: 'Gujarat', lat: 22.4707, lng: 70.0577 },
  { city: 'Morbi', state: 'Gujarat', lat: 22.8173, lng: 70.8370 },
  // Karnataka
  { city: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946 },
  { city: 'Mysuru', state: 'Karnataka', lat: 12.2958, lng: 76.6394 },
  { city: 'Hubballi', state: 'Karnataka', lat: 15.3647, lng: 75.1240 },
  { city: 'Belagavi', state: 'Karnataka', lat: 15.8497, lng: 74.4977 },
  { city: 'Mangaluru', state: 'Karnataka', lat: 12.9141, lng: 74.8560 },
  // Telangana & Andhra Pradesh
  { city: 'Hyderabad', state: 'Telangana', lat: 17.3850, lng: 78.4867 },
  { city: 'Warangal', state: 'Telangana', lat: 17.9689, lng: 79.5941 },
  { city: 'Visakhapatnam', state: 'Andhra Pradesh', lat: 17.6868, lng: 83.2185 },
  { city: 'Vijayawada', state: 'Andhra Pradesh', lat: 16.5062, lng: 80.6480 },
  { city: 'Tirupati', state: 'Andhra Pradesh', lat: 13.6288, lng: 79.4192 },
  { city: 'Guntur', state: 'Andhra Pradesh', lat: 16.3067, lng: 80.4365 },
  // Madhya Pradesh & Chhattisgarh
  { city: 'Indore', state: 'Madhya Pradesh', lat: 22.7196, lng: 75.8577 },
  { city: 'Bhopal', state: 'Madhya Pradesh', lat: 23.2599, lng: 77.4126 },
  { city: 'Jabalpur', state: 'Madhya Pradesh', lat: 23.1815, lng: 79.9864 },
  { city: 'Gwalior', state: 'Madhya Pradesh', lat: 26.2183, lng: 78.1828 },
  { city: 'Ujjain', state: 'Madhya Pradesh', lat: 23.1765, lng: 75.7885 },
  { city: 'Raipur', state: 'Chhattisgarh', lat: 21.2514, lng: 81.6296 },
  { city: 'Bhilai', state: 'Chhattisgarh', lat: 21.1938, lng: 81.3509 },
  { city: 'Bilaspur', state: 'Chhattisgarh', lat: 22.0797, lng: 82.1409 },
  // Delhi NCR, UP, Haryana, Punjab
  { city: 'New Delhi', state: 'Delhi', lat: 28.6139, lng: 77.2090 },
  { city: 'Gurugram', state: 'Haryana', lat: 28.4595, lng: 77.0266 },
  { city: 'Faridabad', state: 'Haryana', lat: 28.4089, lng: 77.3178 },
  { city: 'Panipat', state: 'Haryana', lat: 29.3909, lng: 76.9635 },
  { city: 'Noida', state: 'Uttar Pradesh', lat: 28.5355, lng: 77.3910 },
  { city: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462 },
  { city: 'Kanpur', state: 'Uttar Pradesh', lat: 26.4499, lng: 80.3319 },
  { city: 'Varanasi', state: 'Uttar Pradesh', lat: 25.3176, lng: 82.9739 },
  { city: 'Agra', state: 'Uttar Pradesh', lat: 27.1767, lng: 78.0081 },
  { city: 'Prayagraj', state: 'Uttar Pradesh', lat: 25.4358, lng: 81.8463 },
  { city: 'Ghaziabad', state: 'Uttar Pradesh', lat: 28.6692, lng: 77.4538 },
  { city: 'Ludhiana', state: 'Punjab', lat: 30.9010, lng: 75.8573 },
  { city: 'Amritsar', state: 'Punjab', lat: 31.6340, lng: 74.8723 },
  { city: 'Jalandhar', state: 'Punjab', lat: 31.3260, lng: 75.5762 },
  { city: 'Chandigarh', state: 'Chandigarh', lat: 30.7333, lng: 76.7794 },
  { city: 'Dehradun', state: 'Uttarakhand', lat: 30.3165, lng: 78.0322 },
  { city: 'Haridwar', state: 'Uttarakhand', lat: 29.9457, lng: 78.1642 },
  // Tamil Nadu & Kerala
  { city: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707 },
  { city: 'Coimbatore', state: 'Tamil Nadu', lat: 11.0168, lng: 76.9558 },
  { city: 'Madurai', state: 'Tamil Nadu', lat: 9.9252, lng: 78.1198 },
  { city: 'Tiruppur', state: 'Tamil Nadu', lat: 11.1085, lng: 77.3411 },
  { city: 'Salem', state: 'Tamil Nadu', lat: 11.6643, lng: 78.1460 },
  { city: 'Kochi', state: 'Kerala', lat: 9.9312, lng: 76.2673 },
  { city: 'Thiruvananthapuram', state: 'Kerala', lat: 8.5241, lng: 76.9366 },
  { city: 'Kozhikode', state: 'Kerala', lat: 11.2588, lng: 75.7804 },
  // East & North East
  { city: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639 },
  { city: 'Siliguri', state: 'West Bengal', lat: 26.7271, lng: 88.3953 },
  { city: 'Durgapur', state: 'West Bengal', lat: 23.5204, lng: 87.3119 },
  { city: 'Bhubaneswar', state: 'Odisha', lat: 20.2961, lng: 85.8245 },
  { city: 'Cuttack', state: 'Odisha', lat: 20.4625, lng: 85.8830 },
  { city: 'Rourkela', state: 'Odisha', lat: 22.2604, lng: 84.8536 },
  { city: 'Patna', state: 'Bihar', lat: 25.5941, lng: 85.1376 },
  { city: 'Ranchi', state: 'Jharkhand', lat: 23.3441, lng: 85.3096 },
  { city: 'Jamshedpur', state: 'Jharkhand', lat: 22.8046, lng: 86.2029 },
  { city: 'Dhanbad', state: 'Jharkhand', lat: 23.7957, lng: 86.4304 },
  { city: 'Guwahati', state: 'Assam', lat: 26.1445, lng: 91.7362 },
  { city: 'Panaji', state: 'Goa', lat: 15.4909, lng: 73.8278 },
  { city: 'Shimla', state: 'Himachal Pradesh', lat: 31.1048, lng: 77.1734 },
  { city: 'Srinagar', state: 'Jammu and Kashmir', lat: 34.0837, lng: 74.7973 },
  { city: 'Jammu', state: 'Jammu and Kashmir', lat: 32.7266, lng: 74.8570 },
];

// Accurate simplified regional state polygons across India (Lng 68..97, Lat 8..37)
// Used to extrude state boundary blocks in the Three.js 3D India Map and render the 2D Interactive SVG Map
export const INDIA_STATES_GEOMETRY: IndiaStateBoundary[] = [
  {
    name: 'Jammu and Kashmir',
    code: 'JK',
    center: [75.5, 34.2],
    polygon: [[73.8, 32.5], [76.8, 32.6], [77.5, 34.8], [76.2, 36.2], [74.0, 35.4], [73.6, 33.8]],
  },
  {
    name: 'Ladakh',
    code: 'LA',
    center: [77.8, 34.3],
    polygon: [[76.8, 32.6], [79.6, 32.5], [80.1, 34.9], [78.0, 36.4], [76.2, 36.2], [77.5, 34.8]],
  },
  {
    name: 'Himachal Pradesh',
    code: 'HP',
    center: [77.1, 31.8],
    polygon: [[75.8, 32.5], [78.6, 32.5], [78.8, 31.0], [77.2, 30.6], [76.0, 31.4]],
  },
  {
    name: 'Punjab',
    code: 'PB',
    center: [75.3, 30.9],
    polygon: [[73.9, 30.0], [76.0, 31.4], [76.8, 30.7], [75.8, 29.7], [74.2, 29.8]],
  },
  {
    name: 'Uttarakhand',
    code: 'UK',
    center: [79.1, 30.1],
    polygon: [[77.7, 30.8], [80.8, 30.6], [80.4, 28.9], [78.1, 29.3]],
  },
  {
    name: 'Haryana',
    code: 'HR',
    center: [76.1, 29.1],
    polygon: [[74.6, 29.7], [76.8, 30.4], [77.4, 28.3], [76.0, 27.9], [75.1, 28.8]],
  },
  {
    name: 'Delhi',
    code: 'DL',
    center: [77.2, 28.6],
    polygon: [[76.9, 28.8], [77.4, 28.8], [77.4, 28.4], [76.9, 28.4]],
  },
  {
    name: 'Rajasthan',
    code: 'RJ',
    center: [73.6, 26.7],
    polygon: [[69.5, 26.8], [71.2, 28.9], [74.2, 29.8], [75.1, 28.8], [76.8, 27.4], [77.0, 25.1], [74.5, 23.4], [71.1, 24.6]],
  },
  {
    name: 'Uttar Pradesh',
    code: 'UP',
    center: [80.7, 26.9],
    polygon: [[77.2, 29.4], [80.4, 28.9], [84.3, 27.3], [84.2, 24.4], [81.6, 24.7], [78.4, 25.3], [77.4, 27.2]],
  },
  {
    name: 'Gujarat',
    code: 'GJ',
    center: [71.5, 22.6],
    polygon: [[68.5, 23.6], [71.1, 24.6], [74.3, 23.4], [73.4, 20.3], [72.5, 21.4], [70.4, 20.8], [69.0, 22.3]],
  },
  {
    name: 'Madhya Pradesh',
    code: 'MP',
    center: [77.9, 23.4],
    polygon: [[74.3, 23.4], [76.8, 25.4], [78.4, 25.3], [81.6, 24.7], [82.6, 23.6], [80.6, 21.4], [75.8, 21.3]],
  },
  {
    name: 'Bihar',
    code: 'BR',
    center: [85.8, 25.7],
    polygon: [[83.8, 27.3], [88.1, 26.5], [87.6, 24.6], [83.9, 24.6]],
  },
  {
    name: 'Jharkhand',
    code: 'JH',
    center: [85.4, 23.5],
    polygon: [[83.6, 24.5], [87.6, 24.6], [86.8, 22.1], [83.8, 22.3]],
  },
  {
    name: 'West Bengal',
    code: 'WB',
    center: [87.8, 23.6],
    polygon: [[87.6, 26.8], [89.6, 26.7], [88.8, 24.8], [88.9, 21.6], [86.8, 22.0], [87.4, 24.5]],
  },
  {
    name: 'Chhattisgarh',
    code: 'CG',
    center: [81.9, 21.3],
    polygon: [[80.4, 21.6], [82.6, 23.9], [84.1, 22.6], [82.2, 18.2], [80.3, 18.8]],
  },
  {
    name: 'Odisha',
    code: 'OD',
    center: [84.7, 20.6],
    polygon: [[82.3, 18.5], [84.0, 22.4], [87.2, 21.9], [85.2, 19.3], [82.6, 17.9]],
  },
  {
    name: 'Maharashtra',
    code: 'MH',
    center: [75.8, 19.4],
    polygon: [[72.7, 20.3], [75.8, 21.3], [80.6, 21.4], [80.3, 18.8], [77.6, 18.2], [74.2, 16.0], [73.2, 16.2]],
  },
  {
    name: 'Goa',
    code: 'GA',
    center: [74.0, 15.4],
    polygon: [[73.7, 15.8], [74.3, 15.7], [74.2, 14.9], [73.8, 15.0]],
  },
  {
    name: 'Telangana',
    code: 'TG',
    center: [79.1, 17.9],
    polygon: [[77.4, 18.4], [80.3, 19.0], [81.1, 17.4], [79.3, 16.2], [77.4, 16.3]],
  },
  {
    name: 'Andhra Pradesh',
    code: 'AP',
    center: [79.9, 15.9],
    polygon: [[77.1, 15.9], [79.3, 16.2], [81.1, 17.4], [84.2, 18.6], [80.3, 15.8], [80.1, 13.5], [78.3, 13.3]],
  },
  {
    name: 'Karnataka',
    code: 'KA',
    center: [75.8, 14.7],
    polygon: [[74.1, 15.9], [77.5, 18.0], [77.4, 16.2], [78.3, 13.3], [76.5, 11.7], [74.6, 12.8]],
  },
  {
    name: 'Tamil Nadu',
    code: 'TN',
    center: [78.6, 11.1],
    polygon: [[76.8, 11.8], [78.3, 13.3], [80.3, 13.4], [79.8, 10.3], [77.5, 8.1], [77.1, 9.8]],
  },
  {
    name: 'Kerala',
    code: 'KL',
    center: [76.3, 10.4],
    polygon: [[74.9, 12.7], [76.5, 11.7], [77.4, 8.2], [76.7, 8.4], [75.8, 10.6]],
  },
  {
    name: 'Assam',
    code: 'AS',
    center: [92.6, 26.3],
    polygon: [[89.8, 26.6], [95.6, 27.7], [95.4, 26.8], [92.8, 24.5], [90.0, 25.8]],
  },
  {
    name: 'Arunachal Pradesh',
    code: 'AR',
    center: [94.6, 28.2],
    polygon: [[91.6, 27.6], [96.8, 29.1], [97.3, 27.8], [95.6, 27.7], [92.4, 26.9]],
  },
  {
    name: 'Meghalaya',
    code: 'ML',
    center: [91.3, 25.5],
    polygon: [[89.9, 25.9], [92.7, 25.8], [92.5, 25.1], [90.0, 25.2]],
  },
  {
    name: 'Manipur',
    code: 'MN',
    center: [93.9, 24.7],
    polygon: [[93.1, 25.4], [94.7, 25.4], [94.5, 23.9], [93.1, 24.0]],
  },
  {
    name: 'Nagaland',
    code: 'NL',
    center: [94.5, 26.1],
    polygon: [[93.5, 26.7], [95.2, 26.9], [94.9, 25.4], [93.4, 25.5]],
  },
  {
    name: 'Mizoram',
    code: 'MZ',
    center: [92.8, 23.2],
    polygon: [[92.3, 24.3], [93.4, 24.1], [93.2, 22.0], [92.3, 22.1]],
  },
  {
    name: 'Tripura',
    code: 'TR',
    center: [91.7, 23.8],
    polygon: [[91.2, 24.5], [92.3, 24.4], [92.1, 23.0], [91.2, 23.1]],
  },
  {
    name: 'Sikkim',
    code: 'SK',
    center: [88.5, 27.5],
    polygon: [[88.0, 28.1], [88.9, 28.1], [88.9, 27.1], [88.1, 27.1]],
  },
];

const CITY_ALIASES: Record<string, string> = {
  vizag: 'visakhapatnam',
  waltair: 'visakhapatnam',
  bombay: 'mumbai',
  bangalore: 'bengaluru',
  calcutta: 'kolkata',
  madras: 'chennai',
  poona: 'pune',
  pimpri: 'pune',
  chinchwad: 'pune',
  pcmc: 'pune',
  'pimpri chinchwad': 'pune',
  baroda: 'vadodara',
  trivandrum: 'thiruvananthapuram',
  cochin: 'kochi',
  ernakulam: 'kochi',
  benares: 'varanasi',
  kashi: 'varanasi',
  allahabad: 'prayagraj',
  mysore: 'mysuru',
  mangalore: 'mangaluru',
  aurangabad: 'chhatrapati sambhajinagar (aurangabad)',
  sambhajinagar: 'chhatrapati sambhajinagar (aurangabad)',
  gurgaon: 'gurugram',
  delhi: 'new delhi',
  'delhi ncr': 'new delhi',
  ncr: 'new delhi',
  hubli: 'hubballi',
  belgaum: 'belagavi',
  pondicherry: 'puducherry',
  trichy: 'tiruchirappalli',
  calicut: 'kozhikode',
  gauhati: 'guwahati',
  simla: 'shimla',
  bhubaneshwar: 'bhubaneswar',
  secunderabad: 'hyderabad',
};

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

export function findCityCoordinates(city: string, state: string): { lat: number; lng: number } {
  const rawCity = city.trim().toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const normalizedCity = CITY_ALIASES[rawCity] || rawCity;
  const normalizedState = state.trim().toLowerCase();

  // 1. Exact city + state match
  const exactMatch = INDIA_CITIES_DIRECTORY.find(
    (c) => c.city.toLowerCase() === normalizedCity && c.state.toLowerCase() === normalizedState
  );
  if (exactMatch) return { lat: exactMatch.lat, lng: exactMatch.lng };

  // 2. State-scoped substring match
  if (normalizedCity) {
    const stateSubstringMatch = INDIA_CITIES_DIRECTORY.find(
      (c) =>
        c.state.toLowerCase() === normalizedState &&
        (c.city.toLowerCase().includes(normalizedCity) || normalizedCity.includes(c.city.toLowerCase()))
    );
    if (stateSubstringMatch) return { lat: stateSubstringMatch.lat, lng: stateSubstringMatch.lng };
  }

  // 3. Global city substring match
  if (normalizedCity) {
    const cityOnlyMatch = INDIA_CITIES_DIRECTORY.find(
      (c) => c.city.toLowerCase().includes(normalizedCity) || normalizedCity.includes(c.city.toLowerCase())
    );
    if (cityOnlyMatch) return { lat: cityOnlyMatch.lat, lng: cityOnlyMatch.lng };
  }

  // 4. Nearest fuzzy match (preferring same state, then nationwide)
  if (normalizedCity.length >= 3) {
    const statePool = INDIA_CITIES_DIRECTORY.filter((c) => c.state.toLowerCase() === normalizedState);
    const searchPool = statePool.length > 0 ? statePool : INDIA_CITIES_DIRECTORY;
    let bestMatch: CityCoordinate | null = null;
    let bestScore = Infinity;
    for (const candidate of searchPool) {
      const candName = candidate.city.toLowerCase();
      const dist = levenshteinDistance(normalizedCity, candName);
      const maxLen = Math.max(normalizedCity.length, candName.length);
      if (dist / maxLen <= 0.45 && dist < bestScore) {
        bestScore = dist;
        bestMatch = candidate;
      }
    }
    if (bestMatch) return { lat: bestMatch.lat, lng: bestMatch.lng };
  }

  // 5. Fallback to state center
  const stateBoundary = INDIA_STATES_GEOMETRY.find(
    (s) => s.name.toLowerCase() === normalizedState
  );
  if (stateBoundary) {
    return { lat: stateBoundary.center[1], lng: stateBoundary.center[0] };
  }

  // Fallback to Pune (Event Host City)
  return { lat: 18.5204, lng: 73.8567 };
}
