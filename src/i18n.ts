import { BikeType, Language } from './types';

const LANG_SAVE_KEY = 'tibatiba_lang_v1';

function loadInitialLang(): Language {
  try {
    const raw = localStorage.getItem(LANG_SAVE_KEY);
    if (raw === 'id' || raw === 'en') return raw;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

let currentLang: Language = loadInitialLang();
const langListeners = new Set<(lang: Language) => void>();

export function getLang(): Language {
  return currentLang;
}

export function setLang(lang: Language): void {
  if (lang === currentLang) return;
  currentLang = lang;
  try {
    localStorage.setItem(LANG_SAVE_KEY, lang);
  } catch {
    // ignore storage errors
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang;
    applyDomTranslations();
  }
  for (const cb of langListeners) {
    cb(lang);
  }
}

export function onLangChange(cb: (lang: Language) => void): () => void {
  langListeners.add(cb);
  return () => {
    langListeners.delete(cb);
  };
}

const EN = {
  // General / Loading / Rotate
  loading_init: 'Preparing 3D assets...',
  loading_assets: 'Loading 3D assets ({done}/{total})...',
  loading_shaders: 'Compiling GPU shaders...',
  loading_ready: 'Ready to ride!',
  loading_race: 'Loading Race city assets...',
  loading_race_pct: 'Loading Race assets ({done}/{total})...',
  loading_race_ready: 'Ready to race!',
  loading_freeroam: 'Loading Free Roam Bekasi assets...',
  loading_freeroam_pct: 'Loading Free Roam assets ({done}/{total})...',
  loading_freeroam_ready: 'Ready to explore!',
  loading_downhill: 'Loading Downhill mountain assets...',
  loading_downhill_pct: 'Loading Downhill assets ({done}/{total})...',
  loading_downhill_ready: 'Ready to drop in!',
  loading_webgl_error: 'Unable to start. Enable WebGL 2 and reload.',
  rotate_title: 'ROTATE TO LANDSCAPE',
  rotate_desc: 'Play TIBA-TIBA CYCLING in landscape orientation.',
  player_you: 'YOU',

  // Main Menu & Mode Select
  menu_aria: 'Main Menu',
  menu_modes_aria: 'Select Mode',
  menu_play: 'PLAY',
  menu_settings: 'SETTINGS',
  menu_exit: 'EXIT',
  menu_race: 'RACE',
  menu_downhill: 'DOWNHILL',
  menu_freeroam: 'FREE ROAM',
  menu_back: 'BACK',

  // Garage
  garage_heading: 'GARAGE',
  garage_sub_race: 'RACE MODE · 2-Lap Circuit · 8 Riders',
  garage_sub_freeroam: 'FREE ROAM MODE · Open Bekasi Map · 7 Ride Spots',
  garage_sub_downhill: 'DOWNHILL MODE · 300m Peak to Valley · 2.5 KM',
  garage_go_race: 'START RACE!',
  garage_go_freeroam: 'START ROAMING!',
  garage_go_downhill: 'DROP IN!',
  garage_go_host: 'CREATE ROOM & RIDE!',
  garage_go_join: 'JOIN ROOM',
  garage_back: 'BACK',
  garage_bike_heading: 'BIKE',
  garage_bike_aria: 'Select Bike Type',
  garage_bike_prev: 'Previous bike',
  garage_bike_next: 'Next bike',
  garage_char_heading: 'CHARACTER',
  garage_char_aria: 'Select Character',
  garage_char_prev: 'Previous character',
  garage_char_next: 'Next character',
  stat_speed: 'TOP SPEED',
  stat_accel: 'ACCELERATION',
  stat_hop: 'BUNNYHOP',
  stat_agile: 'AGILITY',
  bike_tag_roadbike: '700c Aero',
  bike_tag_fixie: 'Deep Dish',
  bike_tag_seli: '20" Folding',
  bike_tag_gravel: '700×45c Trail',
  bike_tag_mtb: '29" Full-Sus',
  bike_desc_roadbike: 'Aero roadbike with 2×11-speed groupset & rim brakes. Highest top speed on Jl. Ahmad Yani straights & Flyover descents.',
  bike_desc_fixie: 'Brakeless fixed-gear with 3-spoke & 80mm deep rims, bullhorn bars & foot straps. Hold Brake (S) + Steer (A/D) to skid.',
  bike_desc_seli: '20" folding bike with CNC hinge, 9-speed drivetrain, fenders & rear rack. Most agile with the highest bunnyhop.',
  bike_desc_gravel: '700×45c tanwall tires, 1×12 mullet drivetrain, hydraulic disc brakes, and bikepacking bags. Stable on City Forest gravel and mud.',
  bike_desc_mtb: '29" full-suspension MTB with Kashima fork, 203mm rotors, and 1×12 Eagle. Built for mud, rocks, bunnyhops, and steep trails.',

  // Free Roam Online / Multiplayer
  net_aria: 'Select Connection Mode',
  net_offline: 'OFFLINE',
  net_offline_sub: 'Solo Chill',
  net_online: 'ONLINE',
  net_online_sub: 'Free Co-op',
  mp_name_placeholder: 'Rider Name',
  mp_role_aria: 'Online Role',
  mp_role_host: 'CREATE ROOM (HOST)',
  mp_role_join: 'JOIN ROOM',
  mp_room_placeholder: 'Room Name (e.g. Bekasi Ride)',
  mp_room_default: 'Bekasi Ride',
  mp_vis_aria: 'Room Visibility',
  mp_vis_public: 'PUBLIC (Listed)',
  mp_vis_private: 'PRIVATE (Code Only)',
  mp_hint_public: 'Auto-generates a room code and lists it in public rooms.',
  mp_hint_private: 'Creates a random private room code hidden from the public list.',
  mp_rooms_avail: 'AVAILABLE ROOMS',
  mp_refresh: 'Refresh',
  mp_join_code_placeholder: 'Or enter room code...',
  mp_join_btn: 'JOIN',
  mp_full: 'FULL',
  mp_room_empty: 'No active public rooms yet. Create a new room or enter a private code!',
  mp_room_scanning: 'Scanning active rooms...',
  mp_room_scan_fail: 'Failed to scan rooms. Try Refresh again.',
  mp_creating: 'Creating P2P online room...',
  mp_enter_code: 'Enter a room code first.',
  mp_connecting: 'Connecting to room {code}...',
  mp_room_meta: '{code} · Host: {host} · {players}/{max}',
  mp_host_fallback_priv: 'Public slots full. Private room {code} created.',
  mp_host_ok: 'Room {code} active! Share the code with your friends.',
  mp_join_ok: 'Joined {roomName} ({code})!',
  mp_err_host: 'Failed to host room.',
  mp_err_join: 'Failed to join room.',
  mp_err_peerjs: 'Failed to create PeerJS room',
  mp_err_invalid_code: 'Invalid room code.',
  mp_err_timeout: 'Connection timed out. Check the room code & ensure host is active.',
  mp_err_not_found: 'Room "{code}" not found or host has left.',
  mp_err_network: 'Connection failed ({type}).',
  mp_err_send_join: 'Failed to send join data to host.',
  mp_err_full: 'Room is full (max 12 players).',
  mp_err_host_dc: 'Disconnected from host.',
  mp_err_webrtc: 'Failed to open WebRTC data channel to host.',
  mp_toast_join: '{name} joined the room.',
  mp_toast_leave: '{name} left the room.',
  mp_toast_bell: '{name}: Ring-ring!',
  mp_toast_host_closed: 'Host closed the room. Continuing in offline mode.',
  mp_toast_copied: 'Room code copied: {code}',
  mp_default_name: 'Rider',

  // HUD
  hud_pause_title: 'Pause Menu (Esc)',
  hud_minimap_aria: 'Circuit map',
  hud_pause_aria: 'Pause',
  hud_copy: 'COPY',
  hud_copy_title: 'Copy room code',
  hud_room_host: 'HOST · {code}',
  hud_room_code: 'ROOM · {code}',
  hud_room_online: '{count} ONLINE',
  hud_stamina_title: 'Stamina (Hold Shift to Sprint)',
  hud_stamina: 'STAMINA',
  hud_spot_label: 'SPOT',
  hud_leading_peloton: 'LEADING PELOTON',
  hud_leading_downhill: 'LEADING DOWNHILL',
  hud_leader_gap: 'LEADER  +{sec}S',
  hud_lap: 'LAP {lap} / {total}',
  hud_freeroam_dist: 'FREE ROAM · {km} KM',
  hud_elev: 'ELEV {elev}M · {grade}%',
  hud_wind: 'WIND {speed} KM/H',
  hud_gold: 'GOLD {sec}S',
  hud_ramp_prog: 'RAMP {cur}/{target}',
  hud_flow_suffix: '{label} FLOW',
  hud_mud_stable: 'MUD · STABLE',
  hud_mud_slip: 'MUD · TIRE SLIP!',
  hud_rock_garden: 'ROCK GARDEN · HOLD LINE',
  hud_stream: 'MOUNTAIN STREAM',
  hud_boat_banana: 'BANANA BOAT (NPC DRIVER) · PRESS [F] TO EXIT',
  hud_boat_kapal: 'TOUR BOAT (NPC CAPTAIN) · PRESS [F] TO EXIT',
  hud_boat_speed: 'WATER PARK · PRESS [F] TO RETURN TO PIER',
  hud_mount_bike: 'PRESS [F] TO RIDE BIKE',
  hud_on_foot_dist: 'ON FOOT · BIKE {dist}M',
  hud_roam_mud_mtb: 'MUD · MTB FULL-SUS',
  hud_roam_mud_gravel: 'MUD · GRAVEL STABLE',
  hud_roam_mud_slip: 'MUD · HEAVY & SLIPPERY!',
  hud_roam_river_mtb: 'RIVER · MTB CHARGE',
  hud_roam_river_gravel: 'RIVER · GRAVEL CHARGE',
  hud_roam_river_heavy: 'RIVER · STRONG CURRENT!',
  hud_roam_gravel_mtb: 'TRAIL · MTB FULL-SUS',
  hud_roam_gravel_stable: 'GRAVEL TRAIL · STABLE',
  hud_roam_gravel_tires: 'GRAVEL TRAIL · LOOSE STONES',
  hud_climb: 'CLIMB +{pct}%',
  hud_descent: 'DESCENT -{pct}%',
  hud_nearest_spot: 'NEAREST SPOT  {dist}M',
  hud_all_spots: 'ALL SPOTS DISCOVERED!',
  hud_mount_btn: 'RIDE',
  hud_dismount_btn: 'EXIT',
  hud_touch_joy_aria: 'Steering and pedaling joystick',
  hud_touch_action: 'ACT',
  hud_touch_bell: 'BELL',
  hud_touch_wli: 'WLI',
  hud_touch_hop: 'HOP',
  hud_touch_sprint: 'SPRINT',
  help_pedal: '<kbd>W</kbd> Pedal',
  help_steer: '<kbd>A</kbd><kbd>D</kbd> Steer',
  help_brake: '<kbd>S</kbd> Brake',
  help_sprint: '<kbd>SHIFT</kbd> Sprint',
  help_hop: '<kbd>SPACE</kbd> Bunnyhop',
  help_wheelie: '<kbd>E</kbd> Wheelie',
  help_bell: '<kbd>B</kbd> Bell',
  help_weather: '<kbd>T</kbd> Weather',
  help_time: '<kbd>N</kbd> Time',
  help_cam: '<kbd>C</kbd> Camera',
  help_restart: '<kbd>R</kbd> Restart',
  help_dismount: '<kbd>F</kbd> Exit/Ride',
  help_interact: '<kbd>E</kbd> Action',

  // Pause Menu & Finish Modals
  pause_nav_aria: 'Pause Menu',
  pause_default_sub: 'PAUSED',
  pause_resume: 'RESUME',
  pause_settings: 'SETTINGS',
  pause_restart: 'RESTART',
  pause_main_menu: 'MAIN MENU',
  pause_sub_race: 'RACE MODE  ·  {rank} / 8  ·  {time}',
  pause_sub_freeroam: 'FREE ROAM  ·  {found} / {total} SPOTS  ·  {km} KM  ·  {time}',
  pause_sub_downhill: 'DOWNHILL MODE  ·  {rank} / 6  ·  ELEV {elev}M  ·  {time}',

  modal_resume: 'Resume',
  modal_finish_roam: 'Finish Ride',
  modal_settings: 'Settings',
  modal_restart: 'Restart Race',
  modal_mode: 'Change Mode',
  modal_main_menu: 'Main Menu',

  finish_roam_all: 'True Bekasi Explorer!',
  finish_roam_done: 'Chill Ride Complete',
  finish_roam_sub: 'DURATION {time}  ·  {found}/{total} SPOTS',
  finish_roam_again: 'Ride Again',
  badge_master: 'Bekasi Master',
  badge_coffee: 'Coffee Buddy',
  badge_chill: 'Chill Rider',
  card_roam_head: 'FREE ROAM BEKASI · {bike}',
  stat_distance: 'DISTANCE',
  stat_avg_max: 'AVG / MAX',
  stat_spots: 'BEKASI SPOTS',
  stat_seg_miss: 'SEGMENTS / MISSIONS',
  stat_miss_photo: 'NEAR MISS / PHOTOS',
  stat_combo_hop: 'COMBO / HOPS',

  finish_podium: 'Podium: #{rank} Place!',
  finish_rank: 'Finished #{rank}',
  finish_time_sub: 'FINISH TIME  {time}',
  card_race_head: 'TIBA-TIBA MORNING CRIT · {bike}',
  stat_avg_speed: 'AVG SPEED',
  stat_max_speed: 'MAX SPEED',
  stat_bunnyhop: 'BUNNYHOPS',
  stat_near_miss: 'NEAR MISS',
  stat_photo_cfd: 'CFD PHOTOS',

  title_foto: 'CFD Photo Star',
  title_shortcut: 'Alleyway Ace',
  title_wheelie: 'Wheelie King',
  title_hop: 'Speed Bump Hopper',
  title_miss: 'Weaving Master',
  title_win: 'Morning Crit Champion',
  title_podium: 'Coffee Club Podium',
  title_peloton: '06:45 Peloton Crew',

  finish_dh_podium: 'Downhill Podium: #{rank} Place!',
  finish_dh_rank: 'Finished #{rank}',
  finish_dh_again: 'Drop In Again',
  medal_gold: 'GOLD MEDAL',
  medal_silver: 'SILVER MEDAL',
  medal_bronze: 'BRONZE MEDAL',
  medal_none: 'SAFE FINISH',
  finish_dh_sub: '{medal}  ·  {time}{pb}',
  finish_dh_new_pb: '  ·  NEW PB!',
  finish_dh_pb: '  ·  PB {time}',
  card_dh_head: 'DOWNHILL PEAK - VALLEY · {bike}',
  stat_drop_dist: 'DROP / DIST',
  stat_airtime: 'AIRTIME',
  stat_clean_land: 'CLEAN LANDING',
  stat_obs_photo: 'OBSTACLES / PHOTOS',
  stat_flow_best: 'BEST FLOW',

  // Settings Modal
  settings_heading: 'SETTINGS',
  settings_lang_heading: 'LANGUAGE',
  settings_lang_aria: 'Language',
  settings_lang_prev: 'Previous language',
  settings_lang_next: 'Next language',
  lang_en_name: 'ENGLISH',
  lang_en_tag: 'Default',
  lang_id_name: 'BAHASA INDONESIA',
  lang_id_tag: 'Indonesia',
  settings_quality_heading: 'GRAPHICS QUALITY',
  settings_quality_aria: 'Graphics Quality',
  settings_quality_prev: 'Previous graphics preset',
  settings_quality_next: 'Next graphics preset',
  quality_ringan_name: 'LOW',
  quality_ringan_tag: 'Save FPS',
  quality_standar_name: 'STANDARD',
  quality_standar_tag: 'Balanced',
  quality_tinggi_name: 'HIGH',
  quality_tinggi_tag: 'Full Bloom',
  sound_on: 'SOUND: ON',
  sound_off: 'SOUND: MUTED',
  settings_controls_heading: 'CONTROLS',
  controls_desktop_title: 'Desktop',
  controls_mobile_title: 'Mobile',
  controls_desktop_html:
    '<li><kbd>W</kbd> / <kbd>↑</kbd> Pedal · <kbd>S</kbd> / <kbd>↓</kbd> Brake · <kbd>A</kbd><kbd>D</kbd> Steer</li>' +
    '<li><kbd>SHIFT</kbd> Sprint · <kbd>SPACE</kbd> Bunnyhop · <kbd>E</kbd> Wheelie / Action</li>' +
    '<li><kbd>S</kbd>+<kbd>A/D</kbd> Fixie Skid · <kbd>F</kbd> Exit/Ride · <kbd>B</kbd> Bell</li>' +
    '<li><kbd>C</kbd> Camera · <kbd>T</kbd> Weather · <kbd>N</kbd> Time · <kbd>M</kbd> Sound · <kbd>R</kbd> Restart</li>' +
    '<li><strong>Mouse Look:</strong> Move mouse to orbit camera (click screen to lock cursor · <kbd>ESC</kbd> to Pause).</li>',
  controls_mobile_html:
    '<li><strong>Left Joystick:</strong> Steer, pedal forward &amp; brake.</li>' +
    '<li><strong>Right Screen:</strong> Drag to orbit camera.</li>' +
    '<li><strong>Action Buttons:</strong> Hold <strong>SPRINT</strong> to boost · <strong>HOP</strong>, <strong>WLI</strong>, <strong>BELL</strong>, <strong>EXIT</strong>, <strong>ACT</strong>.</li>' +
    '<li><strong>Pause:</strong> Tap the Pause button below the minimap or tap the top-left logo.</li>',
  settings_close: 'CLOSE',

  // Exit Screen & Ticket Booth Modal
  exit_heading: 'SEE YOU SOON!',
  exit_desc: 'Thanks for riding in TIBA-TIBA CYCLING. You can close this browser tab to exit the game.',
  exit_back: 'BACK TO MENU',
  ticket_heading: 'KALIMALANG WATER PARK TICKET BOOTH',
  ticket_sub: 'Choose a water ride (Free CFD Promo Ticket)',
  ticket_speed_title: 'SPEED BOAT',
  ticket_speed_sub: '72 KM/H · Fast and agile on the canal',
  ticket_speed_price: 'Rp 25.000 · FREE',
  ticket_banana_title: 'BANANA BOAT',
  ticket_banana_sub: '52 KM/H · NPC driver · Sit back and ride the waves',
  ticket_banana_price: 'Rp 35.000 · FREE',
  ticket_kapal_title: 'TOUR BOAT',
  ticket_kapal_sub: 'NPC captain · Relaxing Kalimalang cruise',
  ticket_kapal_price: 'Rp 15.000 · FREE',
  ticket_close: 'CLOSE',

  // Toasts, Countdown, Camera, Weather, Time
  countdown_go: 'GO!',
  countdown_drop: 'DROP IN!',
  cam_chase: 'Camera: Far Chase',
  cam_low: 'Camera: Close Chase',
  cam_helmet: 'Camera: First Person',
  weather_rain: 'Weather: Post-Rain (Wet Asphalt)',
  weather_clear: 'Weather: Clear',
  time_pagi: 'Time: Morning 06:45 WIB',
  time_sore: 'Time: Bekasi Sunset',
  time_malam: 'Time: Bekasi Night Ride',

  toast_freeroam_start: 'Free Roam: press [F] to get off your bike.',
  toast_freeroam_restart: 'Free Roam Restarted!',
  toast_ticket_bought: '{boat} ticket active. Enter the red zone at the Pier to board.',
  toast_boost_strip: 'Boost Strip',
  toast_emak: 'Motorbike Sudden Turn!  +Stamina',
  toast_near_miss_moto: 'Near Miss Motorbike!  +Stamina',
  toast_near_miss_car: 'Near Miss Car!  +Stamina',
  toast_close_call: 'Close Call!  +Stamina',
  toast_hop_clear: 'Bunnyhop Clear!  +Stamina',
  toast_wheelie: 'Sweet Wheelie!  +Stamina',
  toast_bell_clear: 'Ring-Ring! Path Cleared',
  toast_bell: 'Ring-Ring!',
  toast_sidewalk: 'Sidewalk Hop!',
  toast_shortcut_enter: 'Shortcut: {name}',
  toast_shortcut_exit: 'Shortcut Cleared!  +Boost',
  toast_bump: 'Speed Bump!',
  toast_bump_clear: 'Cleared Speed Bump!  +Boost',
  toast_cone: 'Clipped Cone!',
  toast_bump_moto: 'Bumped Motorbike!',
  toast_bump_car: 'Bumped Car!',
  toast_overtake_race: 'Up to P{rank}',
  toast_lap_final: 'Final Lap!',
  toast_lap_n: 'Lap {lap}',
  toast_podium: 'PODIUM #{rank}!',
  toast_photo_race: 'Great Pose!  +Stamina',
  toast_cat_hit: 'Orange Cat Crossing!',
  toast_cat_clear: 'Hopped Over Cat!  +Boost',
  toast_pothole_wet: 'Water Puddle!',
  toast_race_slip: 'Water Puddle! Rear Wheel Slip!',
  toast_pothole: 'Pothole!',
  toast_pothole_clear: 'Cleared Pothole!  +Boost',
  toast_anomaly: 'ANOMALY CYCLIST!',
  toast_anomaly_peloton: 'ANOMALY PELOTON!',
  toast_anomaly_long: 'LONG BIKE ANOMALY PASSING!',
  toast_anomaly_tall: 'TALL BIKE ANOMALY PASSING!',
  toast_webgl_lost: 'WebGL context lost — waiting for GPU recovery...',
  toast_webgl_restored: 'Graphics recovered!',

  // Free Roam Toasts
  toast_spot_found: '{name} ({count}/{total}) +Boost!',
  toast_all_spots: 'All 7 Bekasi Spots Discovered!',
  toast_coffee_boost: 'Coffee Boost at {shop}! +Stamina',
  toast_ramp_alun: 'Alun-Alun Ramp Launch!',
  toast_dismount: 'Off the bike, walking ([F] to ride again)',
  toast_mount: 'Back on the Bike!',
  toast_crash_fall: 'Hard Crash! Walk back & press [F] to lift your bike',
  toast_too_far_bike: 'Too far from bike ({dist}m)',
  toast_near_miss_combo: '{label} ({combo}×)',
  toast_near_miss_plus: '{label} +Stamina',
  toast_combo: 'COMBO {count}× · {label}',
  toast_seg_start: 'SEGMENT STARTED: {name} (Gold {sec}s)',
  toast_seg_finish: '{name}: {time}s{medal}{pb}',
  toast_new_pb: ' · NEW PB!',
  toast_mission_start: 'MISSION: {desc} ({sec}s)',
  toast_mission_done: 'MISSION COMPLETE: {title}! +Full Stamina',
  toast_mission_fail: 'Time Up: {title}',
  toast_photo_pose: 'Ride Photo at {label}!',
  toast_photo_cfd: 'Cool CFD Pose! +Stamina',
  toast_cat_gang: 'Orange Cat Crossing the Alley!',
  toast_cat_gang_clear: 'Hopped Over Cat! +Boost',
  toast_bump_gang: 'Harapan Alley Speed Bump!',
  toast_bike_swap: 'Switched Bike: {bike}!',
  toast_shop_order: 'Ordered {item} at {shop}! +Full Stamina & Buff',
  toast_log_hit: 'Tripped on Fallen Log!',
  toast_log_clear: 'Hopped Over Log! +Boost',
  toast_wild_hit: 'Whoa! Nearly Hit {animal}!',
  toast_wild_clear: 'Hopped Over {animal}! +Boost',
  toast_splash_mud: 'Trail Mud Splash!',
  toast_splash_river: 'Crossed City Forest River!',
  toast_need_ticket: 'Buy a ticket first at the Water Park Booth (red area by the pier).',
  toast_board_banana: 'Riding Banana Boat (NPC driver). Press [F] to exit.',
  toast_board_kapal: 'Riding Tour Boat (NPC captain). Press [F] to exit.',
  toast_board_speed: 'Driving {boat}! Press [F] to return to the pier.',
  toast_leave_boat: 'Returned to Kalimalang Pier. Your bike is parked near the booth.',
  toast_easter_egg: '{tag}: {label}! {action} +Boost',
  easter_tag_first: 'EASTER EGG {count}/{total}',
  easter_tag_repeat: 'EASTER EGG',
  easter_act_bigfoot: 'Watch out!',
  easter_act_pocong: 'Hopping in the bushes!',
  easter_act_kunti: 'Floating by the river!',
  toast_telolet: 'OM TELOLET OM!! Bekasi Bus/Truck Honks Back!',

  // Downhill Toasts
  toast_dh_clean: 'CLEAN LANDING! {sec}S · +BOOST',
  toast_dh_hard: 'Hard Rock Landing!',
  toast_dh_log_clear: 'LOG CLEAR! +BOOST',
  toast_dh_log_hit: 'Hit Fallen Log!',
  toast_dh_rock_hit: 'Hit Trail Rock!',
  toast_dh_wild_dodge: 'Dodged {animal}! +Stamina',
  toast_dh_wild_hit: 'Bumped {animal}!',
  toast_dh_photo: 'TRAIL PHOTO! +Stamina & Boost',
  toast_dh_mud: 'Mud Splash!',
  toast_dh_stream: 'Mountain Stream Splash!',
  toast_dh_checkpoint: 'CHECKPOINT 0{idx}{delta}',
  toast_dh_flow: 'FLOW {count}× · {label}!',
  toast_dh_cliff: 'Off the cliff edge. Respawning.',
  toast_dh_overtake: 'Overtake! Position {rank}',
  wild_dh_pig: 'Wild Boar',
  wild_dh_dog: 'Mountain Dog',
  wild_dh_chicken: 'Valley Chicken',

  // Prompts & Combos
  prompt_ticket: '[E] Buy Kalimalang Water Park Ticket',
  prompt_board_boat: '[E] Board {boat} (Ticket Active)',
  prompt_pier_need_ticket: '[E] Water Park Pier: buy a ticket at the booth first',
  prompt_bike_rack: '[E] Swap Bike (Roadbike / Fixie / Folding / Gravel)',
  prompt_lift_bike: '[F] Lift & Ride Bike',
  prompt_shop: '[E] Order {item} · {shop}',
  prompt_mission: '[E] Mission: {title}',
  prompt_photo: '[E] Pose & Photo · {name}',
  prompt_club_bekasi: '[E] Challenge Bang Rey · Bekasi Loop (1 Lap)',
  prompt_club_gravel: '[E] Challenge Mbak Nisa · Gravel Loop (2 Laps)',
  club_bekasi_short: 'BEKASI LOOP',
  club_gravel_short: 'GRAVEL LOOP',
  toast_club_start: '{club} · {laps} Lap(s) vs {rivals} Rivals!',
  toast_club_lap: 'FINAL LAP {lap}/{total}!',
  toast_club_finish: '{club} Finished #{rank}/{total} ({time}s){pb}',
  toast_club_cancel: 'Club race cancelled.',
  hud_club_race_meta: 'LAP {lap}/{total} · POS {rank}/{count}',
  garage_livery_heading: 'FRAME LIVERY',
  garage_livery_aria: 'Select Frame Livery',
  garage_livery_prev: 'Previous livery',
  garage_livery_next: 'Next livery',
  garage_laps_heading: 'RACE LAPS',
  livery_default: 'FACTORY',
  livery_merah_putih: 'MERAH PUTIH',
  livery_stealth_carbon: 'STEALTH CARBON',
  livery_bekasi_gold: 'BEKASI GOLD',
  livery_neon_mint: 'NEON MINT',
  livery_sunset_coral: 'SUNSET CORAL',
  livery_equipped: 'Equipped',
  livery_select: 'Tap to Equip',
  livery_buy: 'PREVIEW · BUY {cost}',
  settings_bell_heading: 'BELL SOUND',
  settings_bell_aria: 'Select Bell Sound',
  settings_bell_prev: 'Previous bell sound',
  settings_bell_next: 'Next bell sound',
  bell_classic: 'CLASSIC BELL',
  bell_double_ding: 'DOUBLE DING',
  bell_mini_telolet: 'MINI TELOLET',
  toast_coins_earned: '+{coins} Gowes Coins!',
  toast_unlocked: 'Unlocked {name}!',
  toast_need_coins: 'Need {cost} Gowes Coins!',
  hud_draft_ready: 'SLINGSHOT READY!',
  hud_draft_label: 'DRAFT',
  toast_slingshot: 'SLINGSHOT OVERTAKE! +BOOST',
  toast_kom_win: 'KOM FLYOVER! +60 Coins',
  toast_kom_other: '{name} claimed KOM Flyover!',
  toast_water_station: 'Water Station! +45% Stamina',
  toast_final_lap: 'FINAL LAP! Full Gas to Finish!',
  hud_touch_whip: 'WHIP',
  toast_whip_clean: 'CLEAN WHIP! +BOOST & +25 Coins',
  toast_pro_line: 'PRO LINE GATE! +20 Coins',
  toast_dh_hard_crash: 'Heavy Boulder Crash!',
  mp_emote_wave: 'Hi!',
  mp_emote_drink: 'Coffee!',
  mp_emote_wait: 'Wait!',
  mp_duel_btn: 'DUEL',
  toast_duel_start: '{host} started a duel to {target}!',
  toast_duel_win: '{name} won the duel ({sec}s)!',
  hud_duel_meta: 'DUEL → {target}',
  compass_pier: 'Water Park Pier',
  compass_finish: 'Finish {name}',
  compass_bike: 'Your Bike',
  combo_wheelie: 'Wheelie',
  combo_ramp: 'Ramp Launch',
  combo_emak: 'Sudden Turn!',
  combo_near_miss: 'Near Miss',
  combo_bump: 'Hopped Speed Bump',
  combo_cat: 'Hopped Orange Cat',
  combo_log: 'Hopped Fallen Log',
  combo_wild: 'Hopped {animal}',
  combo_photo: 'CFD Photo',
} as const;

export type TranslationKey = keyof typeof EN;

const ID: Record<TranslationKey, string> = {
  // General / Loading / Rotate
  loading_init: 'Menyiapkan aset 3D...',
  loading_assets: 'Memuat aset 3D ({done}/{total})...',
  loading_shaders: 'Menyiapkan shader GPU...',
  loading_ready: 'Siap gowes!',
  loading_race: 'Memuat aset kota Race...',
  loading_race_pct: 'Memuat aset Race ({done}/{total})...',
  loading_race_ready: 'Siap balapan!',
  loading_freeroam: 'Memuat aset Free Roam Bekasi...',
  loading_freeroam_pct: 'Memuat aset Free Roam ({done}/{total})...',
  loading_freeroam_ready: 'Siap jelajah!',
  loading_downhill: 'Memuat aset gunung Downhill...',
  loading_downhill_pct: 'Memuat aset Downhill ({done}/{total})...',
  loading_downhill_ready: 'Siap meluncur!',
  loading_webgl_error: 'Gagal memulai. Aktifkan WebGL 2 lalu muat ulang.',
  rotate_title: 'PUTAR HP KE LANDSCAPE',
  rotate_desc: 'Mainkan TIBA-TIBA CYCLING dalam posisi miring (landscape).',
  player_you: 'KAMU',

  // Main Menu & Mode Select
  menu_aria: 'Menu Utama',
  menu_modes_aria: 'Pilih Mode',
  menu_play: 'MAIN',
  menu_settings: 'PENGATURAN',
  menu_exit: 'KELUAR',
  menu_race: 'BALAPAN',
  menu_downhill: 'TURUN GUNUNG',
  menu_freeroam: 'JALAN-JALAN',
  menu_back: 'KEMBALI',

  // Garage
  garage_heading: 'GARASI',
  garage_sub_race: 'MODE BALAPAN · Sirkuit 2 Putaran · 8 Pembalap',
  garage_sub_freeroam: 'MODE JALAN-JALAN · Peta Terbuka Bekasi · 7 Lokasi Gowes',
  garage_sub_downhill: 'MODE TURUN GUNUNG · Puncak 300m ke Lembah · 2.5 KM',
  garage_go_race: 'GAS BALAPAN!',
  garage_go_freeroam: 'GAS JALAN-JALAN!',
  garage_go_downhill: 'GAS TURUN GUNUNG!',
  garage_go_host: 'BUAT RUANG & GAS!',
  garage_go_join: 'GABUNG RUANG',
  garage_back: 'KEMBALI',
  garage_bike_heading: 'SEPEDA',
  garage_bike_aria: 'Pilih Jenis Sepeda',
  garage_bike_prev: 'Sepeda sebelumnya',
  garage_bike_next: 'Sepeda berikutnya',
  garage_char_heading: 'KARAKTER',
  garage_char_aria: 'Pilih Karakter',
  garage_char_prev: 'Karakter sebelumnya',
  garage_char_next: 'Karakter berikutnya',
  stat_speed: 'KECEPATAN MAKS',
  stat_accel: 'AKSELERASI',
  stat_hop: 'LOMPATAN',
  stat_agile: 'KELINCAHAN',
  bike_tag_roadbike: '700c Balap Aero',
  bike_tag_fixie: 'Velg Tinggi',
  bike_tag_seli: '20" Lipat',
  bike_tag_gravel: '700×45c Jelajah',
  bike_tag_mtb: '29" Suspensi Penuh',
  bike_desc_roadbike: 'Aero roadbike full groupset 2×11-speed & rim brake. Top speed tertinggi di trek lurus Jl. Ahmad Yani & turunan Flyover.',
  bike_desc_fixie: 'Fixed-gear brakeless 3-spoke & velg 80mm, stang bullhorn & foot strap. Tahan Rem (S) + Belok (A/D) untuk skid.',
  bike_desc_seli: 'Sepeda lipat 20" engsel CNC, drivetrain 9-speed, fender & rak belakang. Paling lincah dengan lompatan tertinggi.',
  bike_desc_gravel: 'Ban 700×45c tanwall, drivetrain 1×12 mullet, rem cakram hidrolik, dan tas bikepacking. Stabil di jalur kerikil dan lumpur Hutan Kota.',
  bike_desc_mtb: 'MTB 29" suspensi penuh dengan fork Kashima, cakram 203mm, dan 1×12 Eagle. Tangguh untuk lumpur, batu, lompatan, dan turunan curam.',

  // Free Roam Online / Multiplayer
  net_aria: 'Pilih Mode Koneksi',
  net_offline: 'LURING',
  net_offline_sub: 'Solo Santai',
  net_online: 'DARING',
  net_online_sub: 'Mabar Gratis',
  mp_name_placeholder: 'Nama Goweser',
  mp_role_aria: 'Peran Daring',
  mp_role_host: 'BUAT RUANG (TUAN RUMAH)',
  mp_role_join: 'GABUNG RUANG',
  mp_room_placeholder: 'Nama Ruang (cth: Gowes Bekasi)',
  mp_room_default: 'Gowes Bekasi',
  mp_vis_aria: 'Visibilitas Ruang',
  mp_vis_public: 'PUBLIK (Tampil di Daftar)',
  mp_vis_private: 'PRIVAT (Kode Saja)',
  mp_hint_public: 'Otomatis membuat kode ruang dan menampilkannya di daftar ruang publik.',
  mp_hint_private: 'Membuat kode ruang privat acak yang tidak tampil di daftar publik.',
  mp_rooms_avail: 'RUANG TERSEDIA',
  mp_refresh: 'Muat Ulang',
  mp_join_code_placeholder: 'Atau masukkan kode ruang...',
  mp_join_btn: 'GABUNG',
  mp_full: 'PENUH',
  mp_room_empty: 'Belum ada ruang publik aktif. Buat ruang baru atau masukkan kode privat!',
  mp_room_scanning: 'Mencari ruang aktif...',
  mp_room_scan_fail: 'Gagal memindai ruang. Coba Muat Ulang lagi.',
  mp_creating: 'Membuat ruang daring P2P...',
  mp_enter_code: 'Masukkan kode ruang terlebih dahulu.',
  mp_connecting: 'Menghubungkan ke ruang {code}...',
  mp_room_meta: '{code} · Tuan Rumah: {host} · {players}/{max}',
  mp_host_fallback_priv: 'Slot publik penuh. Ruang privat {code} dibuat.',
  mp_host_ok: 'Ruang {code} aktif! Bagikan kode ke temanmu.',
  mp_join_ok: 'Berhasil gabung ke {roomName} ({code})!',
  mp_err_host: 'Gagal membuat ruang daring.',
  mp_err_join: 'Gagal bergabung ke ruang.',
  mp_err_peerjs: 'Gagal membuat ruang PeerJS',
  mp_err_invalid_code: 'Kode ruang tidak valid.',
  mp_err_timeout: 'Waktu koneksi habis. Pastikan kode ruang benar & tuan rumah masih aktif.',
  mp_err_not_found: 'Ruang "{code}" tidak ditemukan atau tuan rumah sudah keluar.',
  mp_err_network: 'Gagal terhubung ({type}).',
  mp_err_send_join: 'Gagal mengirim data masuk ke tuan rumah.',
  mp_err_full: 'Ruang sudah penuh (maksimal 12 pemain).',
  mp_err_host_dc: 'Koneksi ke tuan rumah terputus.',
  mp_err_webrtc: 'Gagal membuka saluran data WebRTC ke tuan rumah.',
  mp_toast_join: '{name} bergabung ke ruang.',
  mp_toast_leave: '{name} keluar dari ruang.',
  mp_toast_bell: '{name}: Kring-Kring!',
  mp_toast_host_closed: 'Tuan rumah menutup ruang. Lanjut mode luring.',
  mp_toast_copied: 'Kode ruang disalin: {code}',
  mp_default_name: 'Goweser',

  // HUD
  hud_pause_title: 'Menu Jeda (Esc)',
  hud_minimap_aria: 'Peta sirkuit',
  hud_pause_aria: 'Jeda',
  hud_copy: 'SALIN',
  hud_copy_title: 'Salin kode ruang',
  hud_room_host: 'TUAN RUMAH · {code}',
  hud_room_code: 'RUANG · {code}',
  hud_room_online: '{count} DARING',
  hud_stamina_title: 'Stamina (Tahan Shift untuk Kebut)',
  hud_stamina: 'STAMINA',
  hud_spot_label: 'LOKASI',
  hud_leading_peloton: 'MEMIMPIN PELOTON',
  hud_leading_downhill: 'MEMIMPIN TURUN GUNUNG',
  hud_leader_gap: 'PEMIMPIN  +{sec}D',
  hud_lap: 'PUTARAN {lap} / {total}',
  hud_freeroam_dist: 'JALAN-JALAN · {km} KM',
  hud_elev: 'TINGGI {elev}M · {grade}%',
  hud_wind: 'ANGIN {speed} KM/H',
  hud_gold: 'EMAS {sec}D',
  hud_ramp_prog: 'LOMPATAN {cur}/{target}',
  hud_flow_suffix: 'ALUR {label}',
  hud_mud_stable: 'LUMPUR · STABIL',
  hud_mud_slip: 'LUMPUR · BAN SELIP!',
  hud_rock_garden: 'JALUR BATU · JAGA JALUR',
  hud_stream: 'ALIRAN AIR GUNUNG',
  hud_boat_banana: 'PERAHU PISANG (DIKEMUDIKAN NPC) · TEKAN [F] TURUN',
  hud_boat_kapal: 'PERAHU WISATA (DIKEMUDIKAN NPC) · TEKAN [F] TURUN',
  hud_boat_speed: 'WISATA AIR · TEKAN [F] TURUN KE DERMAGA',
  hud_mount_bike: 'TEKAN [F] NAIK SEPEDA',
  hud_on_foot_dist: 'JALAN KAKI · SEPEDA {dist}M',
  hud_roam_mud_mtb: 'LUMPUR · MTB SUSPENSI',
  hud_roam_mud_gravel: 'LUMPUR · GRAVEL STABIL',
  hud_roam_mud_slip: 'LUMPUR · BAN SELIP & BERAT!',
  hud_roam_river_mtb: 'SUNGAI · MTB TERJANG',
  hud_roam_river_gravel: 'SUNGAI · GRAVEL TERJANG',
  hud_roam_river_heavy: 'SUNGAI · ARUS BERAT!',
  hud_roam_gravel_mtb: 'JALUR TANAH · MTB SUSPENSI',
  hud_roam_gravel_stable: 'JALUR KERIKIL · STABIL',
  hud_roam_gravel_tires: 'JALUR KERIKIL · BAN KERIKIL',
  hud_climb: 'TANJAKAN +{pct}%',
  hud_descent: 'TURUNAN -{pct}%',
  hud_nearest_spot: 'LOKASI TERDEKAT  {dist}M',
  hud_all_spots: 'SEMUA LOKASI LENGKAP!',
  hud_mount_btn: 'NAIK',
  hud_dismount_btn: 'TURUN',
  hud_touch_joy_aria: 'Joystick kemudi dan kayuh',
  hud_touch_action: 'AKSI',
  hud_touch_bell: 'BEL',
  hud_touch_wli: 'ANGKAT',
  hud_touch_hop: 'LOMPAT',
  hud_touch_sprint: 'KEBUT',
  help_pedal: '<kbd>W</kbd> Kayuh',
  help_steer: '<kbd>A</kbd><kbd>D</kbd> Belok',
  help_brake: '<kbd>S</kbd> Rem',
  help_sprint: '<kbd>SHIFT</kbd> Kebut',
  help_hop: '<kbd>SPACE</kbd> Lompat',
  help_wheelie: '<kbd>E</kbd> Angkat Ban',
  help_bell: '<kbd>B</kbd> Bel',
  help_weather: '<kbd>T</kbd> Cuaca',
  help_time: '<kbd>N</kbd> Waktu',
  help_cam: '<kbd>C</kbd> Kamera',
  help_restart: '<kbd>R</kbd> Ulang',
  help_dismount: '<kbd>F</kbd> Turun/Naik',
  help_interact: '<kbd>E</kbd> Aksi',

  // Pause Menu & Finish Modals
  pause_nav_aria: 'Menu Jeda',
  pause_default_sub: 'DIJEDA',
  pause_resume: 'LANJUTKAN',
  pause_settings: 'PENGATURAN',
  pause_restart: 'ULANG',
  pause_main_menu: 'MENU UTAMA',
  pause_sub_race: 'MODE BALAPAN  ·  {rank} / 8  ·  {time}',
  pause_sub_freeroam: 'MODE JALAN-JALAN  ·  {found} / {total} LOKASI  ·  {km} KM  ·  {time}',
  pause_sub_downhill: 'MODE TURUN GUNUNG  ·  {rank} / 6  ·  TINGGI {elev}M  ·  {time}',

  modal_resume: 'Lanjutkan',
  modal_finish_roam: 'Selesai Gowes',
  modal_settings: 'Pengaturan',
  modal_restart: 'Ulangi Balapan',
  modal_mode: 'Ganti Mode',
  modal_main_menu: 'Menu Utama',

  finish_roam_all: 'Penjelajah Sejati Bekasi!',
  finish_roam_done: 'Selesai Gowes Santai',
  finish_roam_sub: 'DURASI {time}  ·  {found}/{total} LOKASI',
  finish_roam_again: 'Jalan-Jalan Lagi',
  badge_master: 'Master Bekasi',
  badge_coffee: 'Sobat Ngopi',
  badge_chill: 'Gowes Santai',
  card_roam_head: 'JALAN-JALAN BEKASI · {bike}',
  stat_distance: 'JARAK',
  stat_avg_max: 'RATA / MAKS',
  stat_spots: 'LOKASI BEKASI',
  stat_seg_miss: 'SEGMEN / MISI',
  stat_miss_photo: 'NYARIS / FOTO',
  stat_combo_hop: 'KOMBO / LOMPAT',

  finish_podium: 'Podium: Juara {rank}!',
  finish_rank: 'Finis Posisi {rank}',
  finish_time_sub: 'WAKTU FINIS  {time}',
  card_race_head: 'BALAPAN PAGI TIBA-TIBA · {bike}',
  stat_avg_speed: 'KECEPATAN RATA',
  stat_max_speed: 'KECEPATAN MAKS',
  stat_bunnyhop: 'LOMPATAN',
  stat_near_miss: 'NYARIS SEREMPET',
  stat_photo_cfd: 'FOTO CFD',

  title_foto: 'Artis Fotoyu CFD',
  title_shortcut: 'Jagoan Jalan Tikus',
  title_wheelie: 'Raja Wheelie Bekasi',
  title_hop: 'Kelinci Polisi Tidur',
  title_miss: 'Raja Selap-Selip',
  title_win: 'Juara Morning Crit',
  title_podium: 'Sobat Kopi Tuku',
  title_peloton: 'Peleton Pagi 06:45',

  finish_dh_podium: 'Podium Turun Gunung: Juara {rank}!',
  finish_dh_rank: 'Finis Posisi {rank}',
  finish_dh_again: 'Turun Lagi',
  medal_gold: 'MEDALI EMAS',
  medal_silver: 'MEDALI PERAK',
  medal_bronze: 'MEDALI PERUNGGU',
  medal_none: 'FINIS SELAMAT',
  finish_dh_sub: '{medal}  ·  {time}{pb}',
  finish_dh_new_pb: '  ·  REKOR BARU!',
  finish_dh_pb: '  ·  REKOR {time}',
  card_dh_head: 'TURUN GUNUNG PUNCAK - LEMBAH · {bike}',
  stat_drop_dist: 'TURUNAN / JARAK',
  stat_airtime: 'MELAYANG',
  stat_clean_land: 'MENDARAT MULUS',
  stat_obs_photo: 'RINTANGAN / FOTO',
  stat_flow_best: 'ALUR TERBAIK',

  // Settings Modal
  settings_heading: 'PENGATURAN',
  settings_lang_heading: 'BAHASA',
  settings_lang_aria: 'Bahasa',
  settings_lang_prev: 'Bahasa sebelumnya',
  settings_lang_next: 'Bahasa berikutnya',
  lang_en_name: 'ENGLISH',
  lang_en_tag: 'Bawaan',
  lang_id_name: 'BAHASA INDONESIA',
  lang_id_tag: 'Indonesia',
  settings_quality_heading: 'KUALITAS GRAFIK',
  settings_quality_aria: 'Kualitas Grafis',
  settings_quality_prev: 'Grafis sebelumnya',
  settings_quality_next: 'Grafis berikutnya',
  quality_ringan_name: 'RINGAN',
  quality_ringan_tag: 'Hemat FPS',
  quality_standar_name: 'STANDAR',
  quality_standar_tag: 'Seimbang',
  quality_tinggi_name: 'TINGGI',
  quality_tinggi_tag: 'Bloom Penuh',
  sound_on: 'SUARA: AKTIF',
  sound_off: 'SUARA: BISU',
  settings_controls_heading: 'KONTROL',
  controls_desktop_title: 'Komputer',
  controls_mobile_title: 'Ponsel',
  controls_desktop_html:
    '<li><kbd>W</kbd> / <kbd>↑</kbd> Kayuh · <kbd>S</kbd> / <kbd>↓</kbd> Rem · <kbd>A</kbd><kbd>D</kbd> Belok</li>' +
    '<li><kbd>SHIFT</kbd> Kebut · <kbd>SPACE</kbd> Lompat · <kbd>E</kbd> Angkat Ban / Aksi</li>' +
    '<li><kbd>S</kbd>+<kbd>A/D</kbd> Fixie Skid · <kbd>F</kbd> Turun/Naik · <kbd>B</kbd> Bel</li>' +
    '<li><kbd>C</kbd> Kamera · <kbd>T</kbd> Cuaca · <kbd>N</kbd> Waktu · <kbd>M</kbd> Suara · <kbd>R</kbd> Ulang</li>' +
    '<li><strong>Kamera Mouse:</strong> Gerakkan mouse untuk memutar kamera (klik layar agar kursor terkunci · <kbd>ESC</kbd> untuk Jeda).</li>',
  controls_mobile_html:
    '<li><strong>Joystick Kiri:</strong> Belok, kayuh maju &amp; rem.</li>' +
    '<li><strong>Layar Kanan:</strong> Geser untuk memutar kamera.</li>' +
    '<li><strong>Tombol Aksi:</strong> Tahan <strong>KEBUT</strong> untuk ngebut · <strong>LOMPAT</strong>, <strong>ANGKAT</strong>, <strong>BEL</strong>, <strong>TURUN</strong>, <strong>AKSI</strong>.</li>' +
    '<li><strong>Jeda:</strong> Ketuk tombol Jeda di bawah minimap atau ketuk logo kiri atas.</li>',
  settings_close: 'TUTUP',

  // Exit Screen & Ticket Booth Modal
  exit_heading: 'SAMPAI JUMPA!',
  exit_desc: 'Terima kasih sudah gowes di TIBA-TIBA CYCLING. Silakan tutup tab browser ini untuk keluar dari game.',
  exit_back: 'KEMBALI KE MENU',
  ticket_heading: 'LOKET WISATA AIR KALIMALANG',
  ticket_sub: 'Pilih wahana air yang ingin dinaiki (Tiket Promo Gratis CFD)',
  ticket_speed_title: 'PERAHU CEPAT',
  ticket_speed_sub: '72 KM/H · Cepat dan gesit di kanal',
  ticket_speed_price: 'Rp 25.000 · GRATIS',
  ticket_banana_title: 'PERAHU PISANG',
  ticket_banana_sub: '52 KM/H · Dikemudikan NPC · Duduk dan nikmati ombak',
  ticket_banana_price: 'Rp 35.000 · GRATIS',
  ticket_kapal_title: 'PERAHU WISATA',
  ticket_kapal_sub: 'Dikemudikan NPC · Santai keliling Kalimalang',
  ticket_kapal_price: 'Rp 15.000 · GRATIS',
  ticket_close: 'TUTUP',

  // Toasts, Countdown, Camera, Weather, Time
  countdown_go: 'GOWES!',
  countdown_drop: 'MELUNCUR!',
  cam_chase: 'Kamera: Jarak Jauh',
  cam_low: 'Kamera: Jarak Dekat',
  cam_helmet: 'Kamera: Sudut Pandang',
  weather_rain: 'Cuaca: Habis Hujan (Aspal Basah)',
  weather_clear: 'Cuaca: Cerah',
  time_pagi: 'Waktu: Pagi 06:45 WIB',
  time_sore: 'Waktu: Sore Senja Bekasi',
  time_malam: 'Waktu: Night Ride Bekasi',

  toast_freeroam_start: 'Jalan-Jalan: tekan [F] untuk turun dari sepeda.',
  toast_freeroam_restart: 'Jalan-Jalan Dimulai Ulang!',
  toast_ticket_bought: 'Tiket {boat} aktif. Masuk area merah di Dermaga untuk naik.',
  toast_boost_strip: 'Jalur Boost!',
  toast_emak: 'Emak-Emak Sein Kanan Belok Kiri!  +Stamina',
  toast_near_miss_moto: 'Nyaris Serempet Motor!  +Stamina',
  toast_near_miss_car: 'Nyaris Serempet Mobil!  +Stamina',
  toast_close_call: 'Nyaris Serempet!  +Stamina',
  toast_hop_clear: 'Lompatan Bersih!  +Stamina',
  toast_wheelie: 'Angkat Ban Keren!  +Stamina',
  toast_bell_clear: 'Kring-Kring! Jalan Terbuka',
  toast_bell: 'Kring-Kring!',
  toast_sidewalk: 'Naik Trotoar!',
  toast_shortcut_enter: 'Jalan Tikus: {name}',
  toast_shortcut_exit: 'Potong Jalur!  +Boost',
  toast_bump: 'Polisi Tidur!',
  toast_bump_clear: 'Lompati Polisi Tidur!  +Boost',
  toast_cone: 'Menabrak Kerucut!',
  toast_bump_moto: 'Senggol Motor!',
  toast_bump_car: 'Senggol Mobil!',
  toast_overtake_race: 'Naik ke P{rank}',
  toast_lap_final: 'Putaran Terakhir!',
  toast_lap_n: 'Putaran {lap}',
  toast_podium: 'PODIUM JUARA {rank}!',
  toast_photo_race: 'Pose Keren!  +Stamina',
  toast_cat_hit: 'Kucing Oren Nyebrang!',
  toast_cat_clear: 'Lompati Kucing Oren!  +Boost',
  toast_pothole_wet: 'Genangan Air!',
  toast_race_slip: 'Becekan Air! Ban Tergelincir!',
  toast_pothole: 'Lubang Jalan!',
  toast_pothole_clear: 'Lompati Lubang!  +Boost',
  toast_anomaly: 'PESEPEDA ANOMALI!',
  toast_anomaly_peloton: 'PLETON ANOMALI!',
  toast_anomaly_long: 'ANOMALI SEPEDA PANJANG LEWAT!',
  toast_anomaly_tall: 'ANOMALI SEPEDA TINGGI LEWAT!',

  // Free Roam Toasts
  toast_spot_found: '{name} ({count}/{total}) +Boost!',
  toast_all_spots: 'Semua 7 Spot Bekasi Ditemukan!',
  toast_coffee_boost: 'Kopi Boost di {shop}! +Stamina',
  toast_ramp_alun: 'Lompatan Ramp Alun-Alun!',
  toast_dismount: 'Turun dari sepeda, jalan kaki ([F] untuk naik lagi)',
  toast_mount: 'Naik Sepeda!',
  toast_crash_fall: 'Jatuh Keras! Dekati sepeda & tekan [F] untuk memberdirikan',
  toast_too_far_bike: 'Terlalu jauh dari sepeda ({dist}m)',
  toast_near_miss_combo: '{label} ({combo}×)',
  toast_near_miss_plus: '{label} +Stamina',
  toast_combo: 'KOMBO {count}× · {label}',
  toast_seg_start: 'SEGMEN DIMULAI: {name} (Emas {sec}d)',
  toast_seg_finish: '{name}: {time}d{medal}{pb}',
  toast_new_pb: ' · REKOR BARU!',
  toast_mission_start: 'MISI: {desc} ({sec}s)',
  toast_mission_done: 'MISI SELESAI: {title}! +Full Stamina',
  toast_mission_fail: 'Waktu Habis: {title}',
  toast_photo_pose: 'Foto Gowes di {label}!',
  toast_photo_cfd: 'Pose Keren CFD! +Stamina',
  toast_cat_gang: 'Kucing Oren Nyebrang di Gang!',
  toast_cat_gang_clear: 'Lompati Kucing Oren! +Boost',
  toast_bump_gang: 'Polisi Tidur Gang Harapan!',
  toast_bike_swap: 'Ganti Sepeda: {bike}!',
  toast_shop_order: 'Pesan {item} di {shop}! +Full Stamina & Buff',
  toast_log_hit: 'Tersandung Batang Kayu!',
  toast_log_clear: 'Lompati Batang Kayu! +Boost',
  toast_wild_hit: 'Kaget! Hampir Nabrak {animal}!',
  toast_wild_clear: 'Lompati {animal}! +Boost',
  toast_splash_mud: 'Cipratan Lumpur Trail!',
  toast_splash_river: 'Terjang Sungai Hutan Kota!',
  toast_need_ticket: 'Beli tiket dulu di Loket Wisata Air (area merah sebelah dermaga).',
  toast_board_banana: 'Naik Perahu Pisang (dikemudikan NPC). Tekan [F] untuk turun.',
  toast_board_kapal: 'Naik Perahu Wisata (dikemudikan nahkoda NPC). Tekan [F] untuk turun.',
  toast_board_speed: 'Naik {boat}! Tekan [F] untuk turun kembali ke dermaga.',
  toast_leave_boat: 'Turun ke Dermaga Kalimalang. Sepeda terparkir di dekat loket.',
  toast_easter_egg: '{tag}: {label}! {action} +Boost',
  easter_tag_first: 'RAHASIA {count}/{total}',
  easter_tag_repeat: 'RAHASIA',
  easter_act_bigfoot: 'Awas ketabrak!',
  easter_act_pocong: 'Lompat-lompat di semak!',
  easter_act_kunti: 'Melayang di tepi sungai!',
  toast_telolet: 'OM TELOLET OM!! Bus/Truk Bekasi Membalas!',

  // Downhill Toasts
  toast_dh_clean: 'MENDARAT MULUS! {sec}D · +BOOST',
  toast_dh_hard: 'Mendarat Keras di Batu!',
  toast_dh_log_clear: 'LOMPAT KAYU! +BOOST',
  toast_dh_log_hit: 'Tabrak Batang Pohon!',
  toast_dh_rock_hit: 'Kena Batu Trail!',
  toast_dh_wild_dodge: 'Hindari {animal}! +Stamina',
  toast_dh_wild_hit: 'Senggol {animal}!',
  toast_dh_photo: 'FOTO TRAIL! +Stamina & Boost',
  toast_dh_mud: 'Cipratan Lumpur!',
  toast_dh_stream: 'Terjang Aliran Air!',
  toast_dh_checkpoint: 'POS CEK 0{idx}{delta}',
  toast_dh_flow: 'ALUR {count}× · {label}!',
  toast_dh_cliff: 'Keluar jalur tebing. Kembali ke lintasan.',
  toast_dh_overtake: 'Salip! Posisi {rank}',
  wild_dh_pig: 'Babi Hutan',
  wild_dh_dog: 'Anjing Gunung',
  wild_dh_chicken: 'Ayam Lembah',

  // Prompts & Combos
  prompt_ticket: '[E] Beli Tiket Wisata Air Kalimalang',
  prompt_board_boat: '[E] Naik {boat} (Tiket Aktif)',
  prompt_pier_need_ticket: '[E] Dermaga Wisata Air: beli tiket dulu di loket',
  prompt_bike_rack: '[E] Tukar Sepeda (Roadbike / Fixie / Seli / Gravel)',
  prompt_lift_bike: '[F] Berdirikan & Naik Sepeda',
  prompt_shop: '[E] Pesan {item} · {shop}',
  prompt_mission: '[E] Misi: {title}',
  prompt_photo: '[E] Pose & Foto Gowes · {name}',
  prompt_club_bekasi: '[E] Tantang Bang Rey · Bekasi Loop (1 Putaran)',
  prompt_club_gravel: '[E] Tantang Mbak Nisa · Gravel Loop (2 Putaran)',
  club_bekasi_short: 'BEKASI LOOP',
  club_gravel_short: 'GRAVEL LOOP',
  toast_club_start: '{club} · {laps} Putaran vs {rivals} Lawan!',
  toast_club_lap: 'PUTARAN TERAKHIR {lap}/{total}!',
  toast_club_finish: '{club} Finis #{rank}/{total} ({time}d){pb}',
  toast_club_cancel: 'Balapan klub dibatalkan.',
  hud_club_race_meta: 'PUTARAN {lap}/{total} · POS {rank}/{count}',
  garage_livery_heading: 'WARNA RANGKA',
  garage_livery_aria: 'Pilih Warna Rangka',
  garage_livery_prev: 'Warna sebelumnya',
  garage_livery_next: 'Warna berikutnya',
  garage_laps_heading: 'JUMLAH PUTARAN',
  livery_default: 'STANDAR PABRIK',
  livery_merah_putih: 'MERAH PUTIH',
  livery_stealth_carbon: 'KARBON GELAP',
  livery_bekasi_gold: 'EMAS BEKASI',
  livery_neon_mint: 'HIJAU NEON',
  livery_sunset_coral: 'JINGGA SENJA',
  livery_equipped: 'Dipakai',
  livery_select: 'Ketuk untuk Pakai',
  livery_buy: 'PRATINJAU · BELI {cost}',
  settings_bell_heading: 'SUARA BEL',
  settings_bell_aria: 'Pilih Suara Bel',
  settings_bell_prev: 'Bel sebelumnya',
  settings_bell_next: 'Bel berikutnya',
  bell_classic: 'BEL KLASIK',
  bell_double_ding: 'BEL GANDA',
  bell_mini_telolet: 'TELOLET MINI',
  toast_coins_earned: '+{coins} Koin Gowes!',
  toast_unlocked: 'Terbuka: {name}!',
  toast_need_coins: 'Butuh {cost} Koin Gowes!',
  toast_webgl_lost: 'Konteks WebGL terputus — menunggu pemulihan GPU...',
  toast_webgl_restored: 'Grafis berhasil dipulihkan!',
  hud_draft_ready: 'SLINGSHOT SIAP!',
  hud_draft_label: 'DRAFT',
  toast_slingshot: 'SLINGSHOT SALIP! +BOOST',
  toast_kom_win: 'RAJA TANJAKAN FLYOVER! +60 Koin',
  toast_kom_other: '{name} merebut KOM Flyover!',
  toast_water_station: 'Pos Minum! +45% Stamina',
  toast_final_lap: 'PUTARAN TERAKHIR! Gas Pol!',
  hud_touch_whip: 'WHIP',
  toast_whip_clean: 'WHIP MULUS! +BOOST & +25 Koin',
  toast_pro_line: 'JALUR PRO! +20 Koin',
  toast_dh_hard_crash: 'Tabrak Batu Besar!',
  mp_emote_wave: 'Halo!',
  mp_emote_drink: 'Ngopi!',
  mp_emote_wait: 'Tunggu!',
  mp_duel_btn: 'DUEL',
  toast_duel_start: '{host} mengajak duel ke {target}!',
  toast_duel_win: '{name} menang duel ({sec}d)!',
  hud_duel_meta: 'DUEL → {target}',
  compass_pier: 'Dermaga Wisata Air',
  compass_finish: 'Finis {name}',
  compass_bike: 'Sepeda Kamu',
  combo_wheelie: 'Angkat Ban',
  combo_ramp: 'Lompatan Ramp',
  combo_emak: 'Sein Kanan!',
  combo_near_miss: 'Nyaris Serempet',
  combo_bump: 'Lompati Polisi Tidur',
  combo_cat: 'Lompati Kucing Oren',
  combo_log: 'Lompati Batang Kayu',
  combo_wild: 'Lompati {animal}',
  combo_photo: 'Foto CFD',
};

export function formatOrdinal(n: number): string {
  if (currentLang === 'id') return `KE-${n}`;
  if (n === 1) return '1ST';
  if (n === 2) return '2ND';
  if (n === 3) return '3RD';
  return `${n}TH`;
}

export function t(key: TranslationKey, params?: Record<string, string | number>): string {
  const dict = currentLang === 'id' ? ID : EN;
  let str = dict[key] ?? EN[key];
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}

export function applyDomTranslations(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n as TranslationKey | undefined;
    if (key) el.textContent = t(key);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-html]').forEach((el) => {
    const key = el.dataset.i18nHtml as TranslationKey | undefined;
    if (key) el.innerHTML = t(key);
  });
  root.querySelectorAll<HTMLInputElement>('[data-i18n-placeholder]').forEach((el) => {
    const key = el.dataset.i18nPlaceholder as TranslationKey | undefined;
    if (key) el.placeholder = t(key);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((el) => {
    const key = el.dataset.i18nTitle as TranslationKey | undefined;
    if (key) el.title = t(key);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((el) => {
    const key = el.dataset.i18nAria as TranslationKey | undefined;
    if (key) el.setAttribute('aria-label', t(key));
  });
}

export function localizeDistrictLabel(id: number): string {
  if (id === 0) return '01  /  JL. AHMAD YANI BEKASI';
  if (id === 1) return '02  /  FLYOVER SUMMARECON';
  return currentLang === 'id' ? '03  /  HARAPAN INDAH · NGOPI' : '03  /  HARAPAN INDAH · COFFEE';
}

export function localizeDistrictTitle(id: number): string {
  if (id === 0) return 'Jl. Ahmad Yani Bekasi';
  if (id === 1) return 'Flyover Summarecon';
  return currentLang === 'id' ? 'Harapan Indah, Ngopi' : 'Harapan Indah, Coffee';
}

export function localizeDownhillSectorLabel(id: number): string {
  const en = [
    '01  /  SUMMIT BASECAMP',
    '02  /  PINE FLOW FOREST',
    '03  /  STONE ARCH & ROCKS',
    '04  /  WINDY RIDGE',
    '05  /  VALLEY SPRINT',
  ];
  const idList = [
    '01  /  BASECAMP PUNCAK',
    '02  /  HUTAN PINUS',
    '03  /  GERBANG BATU',
    '04  /  PUNGGUNGAN ANGIN',
    '05  /  SPRINT LEMBAH',
  ];
  return (currentLang === 'id' ? idList : en)[id] ?? en[0];
}

export function localizeDownhillSectorTitle(id: number): string {
  const en = [
    'Summit Basecamp',
    'Pine Flow Forest',
    'Stone Arch & Rock Garden',
    'Windy Ridge',
    'Valley Sprint & Finish Lodge',
  ];
  const idList = [
    'Basecamp Puncak',
    'Hutan Pinus (Pine Flow)',
    'Gerbang Batu & Rock Garden',
    'Punggungan Angin (Windy Ridge)',
    'Sprint Lembah & Finish Lodge',
  ];
  return (currentLang === 'id' ? idList : en)[id] ?? en[0];
}

export function localizeFreeRoamZone(zoneKey: string): string {
  if (currentLang === 'id') return zoneKey;
  const map: Record<string, string> = {
    '01 / JL. AHMAD YANI BEKASI': '01 / JL. AHMAD YANI BEKASI',
    '02 / BUNDARAN SUMMARECON': '02 / SUMMARECON ROUNDABOUT',
    '03 / STADION PATRIOT': '03 / PATRIOT STADIUM',
    '04 / ALUN-ALUN M. HASIBUAN': '04 / M. HASIBUAN TOWN SQUARE',
    '05 / FLYOVER KH NOER ALI': '05 / KH NOER ALI FLYOVER',
    '06 / KANAL KALIMALANG': '06 / KALIMALANG CANAL',
    '06 / WISATA AIR KALIMALANG': '06 / KALIMALANG WATER PARK',
    '07 / KORIDOR NGOPI GALAXY': '07 / GALAXY COFFEE CORRIDOR',
    '08 / GANG HARAPAN': '08 / HARAPAN ALLEY',
    '09 / HUTAN KOTA GRAVEL BEKASI': '09 / BEKASI CITY FOREST GRAVEL',
  };
  return map[zoneKey] ?? zoneKey;
}

export function localizeBoatLabel(kind: 'speedboat' | 'banana' | 'kapal'): string {
  if (kind === 'speedboat') return currentLang === 'id' ? 'Perahu Cepat' : 'Speed Boat';
  if (kind === 'banana') return currentLang === 'id' ? 'Perahu Pisang' : 'Banana Boat';
  return currentLang === 'id' ? 'Perahu Wisata' : 'Tour Boat';
}

export function localizeMission(id: string): { title: string; desc: string } {
  const en: Record<string, { title: string; desc: string }> = {
    'misi-kalimalang': { title: 'Coffee Run to Kalimalang', desc: 'Sprint fast to Kalimalang Bridge' },
    'misi-ramp': { title: 'Town Square Freestyle', desc: 'Jump 2× Ramps at Town Square' },
    'misi-piramida': { title: 'Sprint to the Pyramid', desc: 'Ride fast to Summarecon Roundabout' },
    'misi-gravel': { title: 'City Forest Bridge Run', desc: 'Cross the River & South Forest Bridge' },
    'misi-antar-paket': { title: 'Courier Chain Run', desc: 'Kopdes to Bekasi Hospital' },
    'misi-gravel-clean': { title: 'Clean Gravel Run', desc: 'Cross City Forest without crashing' },
    'misi-nearmiss-kota': { title: 'Bekasi Traffic Slalom', desc: 'Pull off 4x near misses' },
  };
  const idMap: Record<string, { title: string; desc: string }> = {
    'misi-kalimalang': { title: 'Antar Kopi ke Kalimalang', desc: 'Gowes cepat ke Jembatan Kalimalang' },
    'misi-ramp': { title: 'Freestyle Alun-Alun', desc: 'Lompat di 2× Ramp Alun-Alun' },
    'misi-piramida': { title: 'Sprint ke Piramida', desc: 'Gowes cepat ke Bundaran Summarecon' },
    'misi-gravel': { title: 'Jelajah Jembatan Hutan Kota', desc: 'Tembus Sungai & Jembatan Selatan Hutan Kota' },
    'misi-antar-paket': { title: 'Antar Paket Berantai', desc: 'Kopdes ke RSUD Bekasi' },
    'misi-gravel-clean': { title: 'Gravel Tanpa Jatuh', desc: 'Tembus Hutan Kota tanpa jatuh' },
    'misi-nearmiss-kota': { title: 'Slalom Lalu Lintas Bekasi', desc: 'Lakukan 4x salip tipis' },
  };
  return (currentLang === 'id' ? idMap : en)[id] ?? { title: id, desc: '' };
}

export function localizeSegmentName(id: string): string {
  const en: Record<string, string> = {
    'sprint-ayani': 'Jl. Ahmad Yani Sprint',
    'kom-flyover': 'KH Noer Ali Flyover KOM',
    'sprint-kalimalang': 'Kalimalang Canal Sprint',
    'sprint-galaxy': 'Coffee Corridor Sprint',
    'gravel-hutan-kota': 'City Forest Gravel KOM',
  };
  const idMap: Record<string, string> = {
    'sprint-ayani': 'Sprint Jl. Ahmad Yani',
    'kom-flyover': 'KOM Flyover KH Noer Ali',
    'sprint-kalimalang': 'Sprint Kanal Kalimalang',
    'sprint-galaxy': 'Sprint Koridor Ngopi',
    'gravel-hutan-kota': 'KOM Hutan Kota Gravel',
  };
  return (currentLang === 'id' ? idMap : en)[id] ?? id;
}

export function localizeSpotName(id: number): string {
  const en = [
    'Summarecon Inverted Pyramid',
    'Patriot Chandrabhaga Stadium',
    'M. Hasibuan Town Square',
    'KH Noer Ali Flyover Peak',
    'Kalimalang Canal Bridge',
    'Grand Galaxy Coffee Corridor',
    'Bekasi City Forest Gravel',
  ];
  const idMap = [
    'Piramida Terbalik Summarecon',
    'Stadion Patriot Chandrabhaga',
    'Alun-Alun M. Hasibuan',
    'Puncak Flyover KH Noer Ali',
    'Jembatan Kanal Kalimalang',
    'Koridor Ngopi Grand Galaxy',
    'Hutan Kota Gravel Bekasi',
  ];
  return (currentLang === 'id' ? idMap : en)[id] ?? en[0];
}

export function localizeWildlifeLabel(kind: 'buaya' | 'babi' | 'anjing' | 'ayam' | 'kucing'): string {
  const en = {
    buaya: 'River Crocodile',
    babi: 'Wild Boar',
    anjing: 'Stray Dog',
    ayam: 'Forest Chicken',
    kucing: 'Alley Cat',
  };
  const idMap = {
    buaya: 'Buaya Sungai',
    babi: 'Babi Hutan',
    anjing: 'Anjing Kampung',
    ayam: 'Ayam Hutan',
    kucing: 'Kucing Kampung',
  };
  return (currentLang === 'id' ? idMap : en)[kind];
}

export function localizeEasterEggLabel(kind: 'bigfoot' | 'pocong' | 'kuntilanak'): string {
  const en = {
    bigfoot: 'Forest Bigfoot',
    pocong: 'Forest Pocong',
    kuntilanak: 'River Kuntilanak',
  };
  const idMap = {
    bigfoot: 'Bigfoot Hutan Kota',
    pocong: 'Pocong Hutan Kota',
    kuntilanak: 'Kuntilanak Sungai',
  };
  return (currentLang === 'id' ? idMap : en)[kind];
}

export function localizeShortcutName(name: string): string {
  if (currentLang === 'id') return name;
  if (name === 'Gang Harapan') return 'Harapan Alley';
  if (name === 'Gang Warung') return 'Warung Alley';
  return name;
}

export function localizeBikeLabel(bike: BikeType): string {
  if (bike === 'roadbike') return currentLang === 'id' ? 'Sepeda Balap' : 'Roadbike';
  if (bike === 'fixie') return 'Fixie';
  if (bike === 'gravel') return currentLang === 'id' ? 'Sepeda Gravel' : 'Gravel Bike';
  if (bike === 'mtb') return currentLang === 'id' ? 'Sepeda Gunung' : 'Mountain Bike';
  return currentLang === 'id' ? 'Sepeda Lipat' : 'Folding Bike';
}

export function localizeFlowLabel(raw: string): string {
  if (currentLang === 'en') return raw;
  const map: Record<string, string> = {
    'CLEAN LANDING': 'MENDARAT MULUS',
    'LOG CLEAR': 'LOMPAT KAYU',
    'WILDLIFE DODGE': 'HINDARI SATWA',
    'TRAIL PHOTO': 'FOTO TRAIL',
    'WHIP': 'WHIP MULUS',
    'PRO LINE': 'JALUR PRO',
  };
  return map[raw] ?? raw;
}
