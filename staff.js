/* RISE staff tools: sign-in, rota, clock in/out, hours, team and settings.
   Data lives in the RISE database (see api.js and supabase/migrations).
   Lives inside the #staff view of index.html. English and Thai. */
(() => {
  'use strict';
  const R = window.RISE;
  if (!R) return;

  /* =========================================================
     SETTINGS: edit here
     ========================================================= */
  const BREAK_MIN = 60;            // unpaid break taken off any shift longer than BREAK_AFTER
  const BREAK_AFTER = 5 * 60;      // Thai law: 1-hour break after 5 hours of work
  const DAY_LIMIT = 8;             // Thai Labour Protection Act normal hours per day
  const WEEK_LIMIT = 48;           // ... and per week
  const LATE_GRACE = 10;           // minutes before a clock-in counts as late
  const OT_GRACE = 15;             // minutes over the limit before a shift is flagged

  const ROLE_ORDER = ['manager', 'bar', 'floor', 'host', 'kitchen', 'dj'];
  const ROLE_COL = { manager: '#F5D9A4', bar: '#E4B66C', floor: '#8FB8FF', host: '#C6A6FF', kitchen: '#F2A866', dj: '#4FD8A0' };
  const NEED = { manager: 1, bar: 2, floor: 2, kitchen: 1, dj: 1 };   // minimum cover each night
  const TPL = [
    { k: 'early', s: 14 * 60, e: 23 * 60 },
    { k: 'late', s: 16 * 60, e: 25 * 60 },
    { k: 'kitchen', s: 14 * 60 + 30, e: 23 * 60 + 30 },
    { k: 'dj', s: 17 * 60, e: 23 * 60 },
  ];

  /* =========================================================
     TEXT
     ========================================================= */
  const D = {
    en: {
      roles: { manager: 'Manager', bar: 'Bar', floor: 'Floor', host: 'Host', kitchen: 'Kitchen', dj: 'DJ' },
      tpl: { early: 'Early', late: 'Late', kitchen: 'Kitchen', dj: 'DJ set' },
      days: ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'], dow: ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], mon: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
      rota: 'Rota', weekOf: 'Week of {d}', prevWeek: 'Previous week', nextWeek: 'Next week', thisWeek: 'This week', copyLast: 'Copy last week',
      rotaHint: 'Tap any day to add, change or hand over a shift. Hours are paid time, after a {b}-minute break on shifts over 5 hours.',
      staff: 'Staff', hoursCol: 'Hours', nOn: '{n} on', off: 'Off', covered: 'All covered', short: 'Short:',
      workingToday: 'Working today, {d}', nobodyRota: 'Nobody is on the rota today.', inSince: 'In since {t}', notIn: 'Not clocked in',
      newShift: 'New shift', start: 'Start', end: 'Finish', who: 'Who works this shift', paidLine: '{h} paid hours after a {b}-minute break.', paidShort: '{h} paid hours.',
      replaceWarn: '{name} already has a shift that day. Saving replaces it.', saveShift: 'Save shift', removeShift: 'Remove shift', cancel: 'Cancel',
      shiftSaved: 'Shift saved', shiftRemoved: 'Shift removed', badTime: 'Add a start and finish time.',
      copyT: "Copy last week's rota?", copyP: 'This replaces every shift in the week of {d} with last week\'s shifts.', copyBtn: 'Replace this week', copied: 'Rota copied from last week', copyNone: 'Last week has no shifts to copy.',
      clockIn: 'Clock in', tapName: 'Tap your name', onNow: 'On shift now', nobodyIn: 'Nobody is clocked in.', notOnRota: 'Not on the rota today',
      hi: 'Hi {name}', pinIn: 'Enter your PIN to clock in.', pinOut: 'Enter your PIN to clock out.', wrongPin: "That PIN doesn't match. Try again.", del: 'Delete',
      inAt: 'Clocked in at {t}', inSub: 'Have a good shift, {name}.', outAt: 'Clocked out at {t}', outSub: '{d} on site today. Thanks, {name}.', done: 'Done',
      sheetOn: 'Google Sheet connected', sheetOff: 'Google Sheet not connected yet. Hours are saved in the system.', sentSheet: 'Sent to the Google Sheet.', savedDevice: 'Saved on this device.',
      demoPins: 'Demo PINs: Aom 1111, Nok 2222, Beam 3333, Ploy 4444 and so on.',
      hours: 'Hours', hWorked: 'Paid hours worked', hSched: 'Paid hours scheduled', hLate: 'Late arrivals', hMissing: 'Missing clock-outs',
      total: 'Total', sched: 'Rota', diff: 'Difference', sendWeek: 'Send week to Google Sheet', download: 'Download spreadsheet (.csv)',
      fLate: 'Late', fOver: 'Over 8 hours', fMissing: 'No clock-out', fNorota: 'Not on rota', fNoshow: 'No clock-in', fLive: 'On shift now', fWeek: 'Over 48 hours this week',
      hoursNote: 'Paid hours run from clock-in to clock-out, minus a {b}-minute break on shifts over 5 hours. Flags follow Thailand\'s 8-hour day and 48-hour week.',
      tapRow: 'Tap a name to see each shift and fix missed clock-outs.',
      date: 'Date', in: 'In', out: 'Out', paid: 'Paid', fix: 'Fix', addTimes: 'Add times', fixT: 'Fix times for {name}', fixP: '{d}. Leave Out empty if they are still on shift.',
      save: 'Save', timesSaved: 'Times updated', weekSent: 'Week sent to the Google Sheet', connectFirst: 'Connect the Google Sheet first. Download the spreadsheet for now.',
      downloaded: 'Spreadsheet downloaded', demoNote: 'Sample staff and hours, saved on this device. In the live version the rota and hours are shared across every phone and tablet, behind a manager login.', reset: 'Reset sample data', resetDone: 'Sample data reset',
      team: 'Team',
      settings: 'Settings',
      loading: 'Loading…',
      retry: 'Try again',
      edit: 'Edit',
      eNet: 'Can\'t reach the system. Check the internet connection and try again.',
      eServer: 'Something went wrong. Try again.',
      eAuth: 'Please sign in again.',
      login: 'Staff sign-in',
      loginP: 'Managers sign in with their email and password.',
      email: 'Email',
      password: 'Password',
      signIn: 'Sign in',
      signingIn: 'Signing in…',
      eFill: 'Add your email and password.',
      eBad: 'That email and password don\'t match.',
      eLocked: 'Too many tries. Wait 15 minutes, then try again.',
      backToClock: 'Back to clock-in',
      kioskHint: 'This tablet is the RISE clock-in point.',
      mgrSignIn: 'Manager sign-in',
      noTeam: 'No staff added yet. A manager adds the team under Team.',
      teamEmptyRota: 'Add your team under Team first, then build the rota here.',
      teamHint: 'Everyone who works at RISE. Each person clocks in with their own 4-digit PIN. Tables show who looks after which part of the floor.',
      addPerson: 'Add person',
      editPerson: 'Edit {name}',
      newPerson: 'New team member',
      name: 'Name',
      role: 'Role',
      tables: 'Their tables',
      tablesHint: 'Tap the tables this person looks after. Leave empty for bar, kitchen and DJ.',
      noTables: 'No tables',
      pinSet: 'PIN set',
      pinNone: 'No PIN yet',
      newPin: 'New PIN',
      pinT: '{name}\'s PIN',
      pinP: 'Give this PIN to {name} in person. It won\'t be shown again. They use it to clock in and out.',
      personSaved: 'Saved',
      personLeft: 'Marked as left',
      former: 'Former staff',
      reactivate: 'Bring back',
      removePerson: 'Mark as left',
      removeHint: 'Their hours stay on record and future shifts are removed.',
      teamEmpty: 'No one added yet. Add each person who works at RISE, then give them their PIN.',
      eName: 'Add a name.',
      account: 'Your account',
      signedInAs: 'Signed in as {e}',
      changePw: 'Change password',
      oldPw: 'Current password',
      newPw: 'New password (8 or more characters)',
      pwSaved: 'Password changed',
      eOld: 'Current password is wrong.',
      eShort: 'Use at least 8 characters.',
      mustChange: 'You signed in with a temporary password. Set your own in Settings.',
      mustChangeHere: 'You signed in with a temporary password. Set your own below.',
      signOut: 'Sign out',
      online: 'Online bookings',
      modePreview: 'Preview',
      modeRequest: 'Live, no deposit',
      modeNow: 'Now: {m}',
      modePreviewD: 'Guests can try the booking flow. Bookings are saved as tests, shown striped on the bookings timeline, and no table is held.',
      modeRequestD: 'Online bookings are real and hold the table. No deposit is taken until card and PromptPay payments are connected.',
      goLive: 'Switch to live',
      goPreview: 'Back to preview',
      goLiveT: 'Take real bookings?',
      goLiveP: 'Test bookings are cleared and every new online booking holds a real table. Check the floor plan matches the restaurant first.',
      modeSaved: 'Online bookings updated',
      depositSoon: 'Deposits by card and PromptPay switch on once RISE\'s Stripe account is connected.',
      tablet: 'Clock-in tablet',
      tabletP: 'Set up the bar tablet once: sign in on it, then tap the button below. It stays on the clock-in screen and can\'t see bookings or hours. You\'re signed out on that device afterwards.',
      makeTablet: 'Use this device as the clock-in tablet',
      tabletDone: 'This device is now the clock-in tablet',
      tabletsN: 'Tablets set up: {n}',
      resetTablets: 'Sign out all tablets',
      resetTabletsDone: 'All tablets signed out',
      managers: 'Manager logins',
      addMgr: 'Add manager',
      mgrEmail: 'Their email',
      mgrName: 'Their name',
      mgrPwT: 'Login for {e}',
      mgrPwP: 'Temporary password: {p}. Send it to them privately. They set their own when they first sign in.',
      mgrPwP2: 'That\'s their temporary password. Send it to them privately. They set their own when they first sign in.',
      resetPw: 'Reset password',
      removeMgr: 'Remove',
      you: 'you',
      pending: 'hasn\'t signed in yet',
      removeMgrT: 'Remove {e}?',
      removeMgrP: 'They are signed out everywhere and can no longer sign in.',
      mgrRemoved: 'Manager removed',
      eEmail: 'Add a valid email.',
      create: 'Create login',
      sheet: 'Google Sheet',
      sheetOffShort: 'Not connected',
      sheetOnP: 'Every clock-in and clock-out is sent to the RISE Timesheet automatically.',
      sheetOffP: 'Not connected yet. Hours are still saved in the system and can be downloaded as a spreadsheet from Hours.',
      ePinLeft: 'That PIN doesn\'t match. {n} tries left.',
      eLockedPin: 'Too many wrong PINs. Try again in 5 minutes or ask a manager.',
      eJust: 'You clocked in at {t} a moment ago. Tap Done.',
      eNoPin: 'No PIN set for you yet. Ask a manager.',
      savedSys: 'Saved.',
      eFuture: 'That time hasn\'t happened yet.',
      eTimes: 'Check the times. Out must be after In.',
      bookings: 'Bookings',
    },
    th: {
      roles: { manager: 'ผู้จัดการ', bar: 'บาร์', floor: 'พนักงานบริการ', host: 'ต้อนรับ', kitchen: 'ครัว', dj: 'ดีเจ' },
      tpl: { early: 'กะแรก', late: 'กะดึก', kitchen: 'กะครัว', dj: 'ดีเจ' },
      days: ['อาทิตย์','จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์'], dow: ['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'], mon: ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'],
      rota: 'ตารางกะ', weekOf: 'สัปดาห์ของ {d}', prevWeek: 'สัปดาห์ก่อน', nextWeek: 'สัปดาห์ถัดไป', thisWeek: 'สัปดาห์นี้', copyLast: 'คัดลอกสัปดาห์ก่อน',
      rotaHint: 'แตะช่องวันเพื่อเพิ่ม แก้ไข หรือโอนกะให้คนอื่น ชั่วโมงงานหักพัก {b} นาทีสำหรับกะที่เกิน 5 ชั่วโมง',
      staff: 'พนักงาน', hoursCol: 'ชั่วโมง', nOn: 'ทำงาน {n} คน', off: 'หยุด', covered: 'คนครบ', short: 'ขาด:',
      workingToday: 'ทำงานวันนี้ {d}', nobodyRota: 'วันนี้ไม่มีใครในตารางกะ', inSince: 'เข้างาน {t}', notIn: 'ยังไม่ลงเวลา',
      newShift: 'กะใหม่', start: 'เริ่ม', end: 'เลิก', who: 'ผู้ทำกะนี้', paidLine: 'ชั่วโมงงาน {h} ชม. หลังหักพัก {b} นาที', paidShort: 'ชั่วโมงงาน {h} ชม.',
      replaceWarn: 'วันนั้น {name} มีกะอยู่แล้ว การบันทึกจะแทนที่กะเดิม', saveShift: 'บันทึกกะ', removeShift: 'ลบกะ', cancel: 'ยกเลิก',
      shiftSaved: 'บันทึกกะแล้ว', shiftRemoved: 'ลบกะแล้ว', badTime: 'กรุณาใส่เวลาเริ่มและเวลาเลิก',
      copyT: 'คัดลอกตารางกะสัปดาห์ก่อน?', copyP: 'ระบบจะแทนที่กะทั้งหมดในสัปดาห์ของ {d} ด้วยกะของสัปดาห์ก่อน', copyBtn: 'แทนที่สัปดาห์นี้', copied: 'คัดลอกตารางกะจากสัปดาห์ก่อนแล้ว', copyNone: 'สัปดาห์ก่อนไม่มีกะให้คัดลอก',
      clockIn: 'ลงเวลา', tapName: 'แตะชื่อของคุณ', onNow: 'กำลังทำงานอยู่', nobodyIn: 'ยังไม่มีใครลงเวลาเข้า', notOnRota: 'วันนี้ไม่มีกะ',
      hi: 'สวัสดี {name}', pinIn: 'ใส่รหัส PIN เพื่อลงเวลาเข้างาน', pinOut: 'ใส่รหัส PIN เพื่อลงเวลาออก', wrongPin: 'รหัส PIN ไม่ถูกต้อง ลองอีกครั้ง', del: 'ลบ',
      inAt: 'ลงเวลาเข้างาน {t}', inSub: 'ขอให้ทำงานราบรื่นนะ {name}', outAt: 'ลงเวลาออก {t}', outSub: 'วันนี้อยู่ที่ร้าน {d} ขอบคุณนะ {name}', done: 'เสร็จสิ้น',
      sheetOn: 'เชื่อมต่อ Google Sheet แล้ว', sheetOff: 'ยังไม่ได้เชื่อมต่อ Google Sheet ชั่วโมงงานบันทึกในระบบแล้ว', sentSheet: 'ส่งไปยัง Google Sheet แล้ว', savedDevice: 'บันทึกไว้ในเครื่องนี้แล้ว',
      demoPins: 'PIN ทดลอง: Aom 1111, Nok 2222, Beam 3333, Ploy 4444 ฯลฯ',
      hours: 'ชั่วโมงงาน', hWorked: 'ชั่วโมงทำงานจริง', hSched: 'ชั่วโมงตามตาราง', hLate: 'มาสาย', hMissing: 'ไม่ได้ลงเวลาออก',
      total: 'รวม', sched: 'ตาราง', diff: 'ส่วนต่าง', sendWeek: 'ส่งสัปดาห์นี้ไป Google Sheet', download: 'ดาวน์โหลดสเปรดชีต (.csv)',
      fLate: 'มาสาย', fOver: 'เกิน 8 ชั่วโมง', fMissing: 'ไม่ลงเวลาออก', fNorota: 'ไม่มีในตาราง', fNoshow: 'ไม่ลงเวลาเข้า', fLive: 'กำลังทำงาน', fWeek: 'เกิน 48 ชั่วโมงในสัปดาห์นี้',
      hoursNote: 'ชั่วโมงงานนับจากเวลาเข้าถึงเวลาออก หักพัก {b} นาทีสำหรับกะที่เกิน 5 ชั่วโมง การแจ้งเตือนอิงตามเกณฑ์ 8 ชั่วโมงต่อวันและ 48 ชั่วโมงต่อสัปดาห์',
      tapRow: 'แตะชื่อเพื่อดูแต่ละกะ และแก้ไขกรณีลืมลงเวลาออก',
      date: 'วันที่', in: 'เข้า', out: 'ออก', paid: 'ชั่วโมง', fix: 'แก้ไข', addTimes: 'เพิ่มเวลา', fixT: 'แก้ไขเวลาของ {name}', fixP: '{d} เว้นช่องเวลาออกว่างไว้หากยังทำงานอยู่',
      save: 'บันทึก', timesSaved: 'อัปเดตเวลาแล้ว', weekSent: 'ส่งข้อมูลสัปดาห์ไป Google Sheet แล้ว', connectFirst: 'ต้องเชื่อมต่อ Google Sheet ก่อน ตอนนี้ดาวน์โหลดสเปรดชีตไปก่อนได้',
      downloaded: 'ดาวน์โหลดสเปรดชีตแล้ว', demoNote: 'ข้อมูลพนักงานและชั่วโมงงานตัวอย่าง บันทึกไว้ในเครื่องนี้ ในเวอร์ชันจริงตารางกะและชั่วโมงงานจะใช้ร่วมกันทุกเครื่อง และต้องล็อกอินผู้จัดการ', reset: 'รีเซ็ตข้อมูลตัวอย่าง', resetDone: 'รีเซ็ตข้อมูลตัวอย่างแล้ว',
      team: 'ทีมงาน',
      settings: 'ตั้งค่า',
      loading: 'กำลังโหลด…',
      retry: 'ลองอีกครั้ง',
      edit: 'แก้ไข',
      eNet: 'เชื่อมต่อระบบไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง',
      eServer: 'เกิดข้อผิดพลาด ลองอีกครั้ง',
      eAuth: 'กรุณาเข้าสู่ระบบอีกครั้ง',
      login: 'เข้าสู่ระบบพนักงาน',
      loginP: 'ผู้จัดการเข้าสู่ระบบด้วยอีเมลและรหัสผ่าน',
      email: 'อีเมล',
      password: 'รหัสผ่าน',
      signIn: 'เข้าสู่ระบบ',
      signingIn: 'กำลังเข้าสู่ระบบ…',
      eFill: 'กรุณาใส่อีเมลและรหัสผ่าน',
      eBad: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
      eLocked: 'ลองผิดหลายครั้งเกินไป กรุณารอ 15 นาทีแล้วลองใหม่',
      backToClock: 'กลับไปหน้าลงเวลา',
      kioskHint: 'แท็บเล็ตนี้ใช้สำหรับลงเวลาเข้า-ออกงานของ RISE',
      mgrSignIn: 'ผู้จัดการเข้าสู่ระบบ',
      noTeam: 'ยังไม่มีรายชื่อพนักงาน ผู้จัดการเพิ่มทีมงานได้ที่เมนูทีมงาน',
      teamEmptyRota: 'เพิ่มทีมงานที่เมนูทีมงานก่อน แล้วจึงจัดตารางกะที่นี่',
      teamHint: 'รายชื่อทุกคนที่ทำงานที่ RISE แต่ละคนลงเวลาด้วยรหัส PIN 4 หลักของตัวเอง โต๊ะที่ระบุแสดงว่าใครดูแลโซนไหน',
      addPerson: 'เพิ่มพนักงาน',
      editPerson: 'แก้ไข {name}',
      newPerson: 'พนักงานใหม่',
      name: 'ชื่อ',
      role: 'ตำแหน่ง',
      tables: 'โต๊ะที่ดูแล',
      tablesHint: 'แตะเลือกโต๊ะที่คนนี้ดูแล เว้นว่างไว้สำหรับบาร์ ครัว และดีเจ',
      noTables: 'ไม่มีโต๊ะ',
      pinSet: 'ตั้ง PIN แล้ว',
      pinNone: 'ยังไม่มี PIN',
      newPin: 'PIN ใหม่',
      pinT: 'รหัส PIN ของ {name}',
      pinP: 'แจ้งรหัส PIN นี้ให้ {name} ทราบด้วยตัวเอง รหัสจะไม่แสดงอีก ใช้สำหรับลงเวลาเข้าและออกงาน',
      personSaved: 'บันทึกแล้ว',
      personLeft: 'บันทึกว่าลาออกแล้ว',
      former: 'พนักงานที่ลาออก',
      reactivate: 'กลับมาทำงาน',
      removePerson: 'บันทึกว่าลาออก',
      removeHint: 'ชั่วโมงงานเดิมยังเก็บไว้ และกะในอนาคตจะถูกลบ',
      teamEmpty: 'ยังไม่มีรายชื่อ เพิ่มทุกคนที่ทำงานที่ RISE แล้วแจ้งรหัส PIN ให้แต่ละคน',
      eName: 'กรุณาใส่ชื่อ',
      account: 'บัญชีของคุณ',
      signedInAs: 'เข้าสู่ระบบในชื่อ {e}',
      changePw: 'เปลี่ยนรหัสผ่าน',
      oldPw: 'รหัสผ่านปัจจุบัน',
      newPw: 'รหัสผ่านใหม่ (8 ตัวอักษรขึ้นไป)',
      pwSaved: 'เปลี่ยนรหัสผ่านแล้ว',
      eOld: 'รหัสผ่านปัจจุบันไม่ถูกต้อง',
      eShort: 'ใช้อย่างน้อย 8 ตัวอักษร',
      mustChange: 'คุณเข้าสู่ระบบด้วยรหัสผ่านชั่วคราว กรุณาตั้งรหัสผ่านของคุณเองที่เมนูตั้งค่า',
      mustChangeHere: 'คุณเข้าสู่ระบบด้วยรหัสผ่านชั่วคราว กรุณาตั้งรหัสผ่านของคุณเองด้านล่าง',
      signOut: 'ออกจากระบบ',
      online: 'การจองออนไลน์',
      modePreview: 'ช่วงทดลอง',
      modeRequest: 'เปิดจริง ไม่ต้องมัดจำ',
      modeNow: 'ตอนนี้: {m}',
      modePreviewD: 'ลูกค้าทดลองใช้ระบบจองได้ การจองจะบันทึกเป็นการทดสอบ แสดงเป็นแถบลายในตารางการจอง และยังไม่กันโต๊ะจริง',
      modeRequestD: 'การจองออนไลน์เป็นการจองจริงและกันโต๊ะไว้ ยังไม่เก็บมัดจำจนกว่าจะเชื่อมต่อระบบชำระเงินด้วยบัตรและพร้อมเพย์',
      goLive: 'เปิดรับจองจริง',
      goPreview: 'กลับไปช่วงทดลอง',
      goLiveT: 'เปิดรับการจองจริง?',
      goLiveP: 'การจองทดสอบจะถูกลบ และการจองออนไลน์ใหม่ทุกรายการจะกันโต๊ะจริง กรุณาตรวจสอบว่าผังโต๊ะตรงกับร้านก่อน',
      modeSaved: 'อัปเดตการจองออนไลน์แล้ว',
      depositSoon: 'ระบบมัดจำด้วยบัตรและพร้อมเพย์จะเปิดเมื่อเชื่อมต่อบัญชี Stripe ของ RISE แล้ว',
      tablet: 'แท็บเล็ตลงเวลา',
      tabletP: 'ตั้งค่าแท็บเล็ตที่บาร์ครั้งเดียว: เข้าสู่ระบบบนแท็บเล็ต แล้วแตะปุ่มด้านล่าง เครื่องจะอยู่ที่หน้าลงเวลาและดูการจองหรือชั่วโมงงานไม่ได้ หลังจากนั้นคุณจะออกจากระบบบนเครื่องนั้นอัตโนมัติ',
      makeTablet: 'ใช้เครื่องนี้เป็นแท็บเล็ตลงเวลา',
      tabletDone: 'ตั้งเครื่องนี้เป็นแท็บเล็ตลงเวลาแล้ว',
      tabletsN: 'แท็บเล็ตที่ตั้งค่าแล้ว: {n}',
      resetTablets: 'ออกจากระบบแท็บเล็ตทั้งหมด',
      resetTabletsDone: 'ออกจากระบบแท็บเล็ตทั้งหมดแล้ว',
      managers: 'บัญชีผู้จัดการ',
      addMgr: 'เพิ่มผู้จัดการ',
      mgrEmail: 'อีเมลของผู้จัดการ',
      mgrName: 'ชื่อ',
      mgrPwT: 'บัญชีสำหรับ {e}',
      mgrPwP: 'รหัสผ่านชั่วคราว: {p} ส่งให้ผู้จัดการแบบส่วนตัว และให้ตั้งรหัสผ่านของตัวเองเมื่อเข้าสู่ระบบครั้งแรก',
      mgrPwP2: 'นี่คือรหัสผ่านชั่วคราว ส่งให้ผู้จัดการแบบส่วนตัว และให้ตั้งรหัสผ่านของตัวเองเมื่อเข้าสู่ระบบครั้งแรก',
      resetPw: 'รีเซ็ตรหัสผ่าน',
      removeMgr: 'ลบ',
      you: 'คุณ',
      pending: 'ยังไม่เคยเข้าสู่ระบบ',
      removeMgrT: 'ลบ {e}?',
      removeMgrP: 'บัญชีนี้จะออกจากระบบทุกเครื่องและเข้าสู่ระบบไม่ได้อีก',
      mgrRemoved: 'ลบผู้จัดการแล้ว',
      eEmail: 'กรุณาใส่อีเมลที่ถูกต้อง',
      create: 'สร้างบัญชี',
      sheet: 'Google Sheet',
      sheetOffShort: 'ยังไม่ได้เชื่อมต่อ',
      sheetOnP: 'ทุกการลงเวลาเข้าและออกจะส่งไปยัง RISE Timesheet โดยอัตโนมัติ',
      sheetOffP: 'ยังไม่ได้เชื่อมต่อ ชั่วโมงงานยังบันทึกในระบบ และดาวน์โหลดเป็นสเปรดชีตได้ที่เมนูชั่วโมงงาน',
      ePinLeft: 'รหัส PIN ไม่ถูกต้อง เหลืออีก {n} ครั้ง',
      eLockedPin: 'ใส่รหัส PIN ผิดหลายครั้งเกินไป ลองใหม่ใน 5 นาทีหรือแจ้งผู้จัดการ',
      eJust: 'คุณเพิ่งลงเวลาเข้างานเมื่อ {t} แตะเสร็จสิ้น',
      eNoPin: 'คุณยังไม่มีรหัส PIN กรุณาแจ้งผู้จัดการ',
      savedSys: 'บันทึกแล้ว',
      eFuture: 'เวลานี้ยังมาไม่ถึง',
      eTimes: 'กรุณาตรวจสอบเวลา เวลาออกต้องอยู่หลังเวลาเข้า',
      bookings: 'การจอง',
    },
  };

  /* =========================================================
     Helpers
     ========================================================= */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const L = () => D[R.lang()] || D.en;
  const t = (k, v = {}) => String(L()[k] ?? D.en[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const hm = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
  const H = 3600e3, BKK = 7 * H;
  const bkk = ms => new Date((ms ?? Date.now()) + BKK);
  const clock = ms => { const d = bkk(ms); return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); };
  const keyOf = ms => bkk(ms).toISOString().slice(0, 10);
  const bizKey = ms => keyOf(ms - 6 * H);              // 00:00–05:59 belongs to the night before
  const today = () => bizKey(Date.now());
  const parse = k => new Date(k + 'T00:00:00Z');
  const addDays = (k, n) => { const d = parse(k); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const weekOf = k => addDays(k, -((parse(k).getUTCDay() + 6) % 7));   // Monday
  const epoch = (k, min) => parse(k).getTime() + min * 60000 - BKK;    // Bangkok minutes on day k → UTC ms
  const minOf = (ms, k) => Math.round((ms - epoch(k, 0)) / 60000);
  const dayShort = k => { const d = parse(k); return L().dow[d.getUTCDay()] + ' ' + d.getUTCDate(); };
  const dayLong = k => { const d = parse(k); return L().days[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + L().mon[d.getUTCMonth()]; };
  const dur = m => { m = Math.max(0, Math.round(m)); const h = Math.floor(m / 60), x = m % 60; return R.lang() === 'th' ? (h ? h + ' ชม. ' : '') + x + ' นาที' : (h ? h + 'h ' : '') + x + 'm'; };
  const paidMin = onsite => onsite > BREAK_AFTER ? onsite - BREAK_MIN : onsite;
  const hrs = m => (m / 60).toFixed(1);
  const toMin = v => { const m = /^(\d{1,2}):(\d{2})/.exec(v || ''); return m ? +m[1] * 60 + +m[2] : null; };
  function rng(seed) {
    let h = 1779033703 ^ seed.length;
    for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
    let a = h >>> 0;
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let x = Math.imul(a ^ a >>> 15, 1 | a); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
  }

  /* =========================================================
     Data, from the RISE database
     ========================================================= */
  const API = window.RISE_API;
  const S = { staff: [], shifts: [], punches: [], sheet: false, ok: false, err: null, range: null, kind: null };
  const team = () => S.staff.filter(p => p.active !== false);
  const errText = code => t({ network: 'eNet', auth: 'eAuth' }[code] || 'eServer');
  let loading = null;
  function load() {
    if (!API || !API.hasDevice()) return Promise.resolve();
    if (loading) return loading;
    loading = (async () => {
      try {
        if (API.isManager()) {
          const ws = [ui.rotaWeek, ui.hoursWeek, weekOf(today())].sort();
          const from = addDays(ws[0], -7), to = addDays(ws[2], 13);
          const r = await API.manager('rise_staff_data', { p_from: from, p_to: to });
          Object.assign(S, { staff: r.staff || [], shifts: r.shifts || [], punches: r.punches || [], sheet: !!r.sheet, range: [from, to], ok: true, err: null, kind: 'manager' });
        } else {
          const r = await API.device('rise_clock_board', {});
          Object.assign(S, { staff: r.staff || [], shifts: r.shifts || [], punches: r.punches || [], sheet: !!r.sheet, range: null, ok: true, err: null, kind: 'kiosk' });
        }
      } catch (e) { S.err = e.code || 'server'; }
      loading = null;
    })();
    return loading;
  }
  const needLoad = () => !S.ok || S.kind !== (API.isManager() ? 'manager' : 'kiosk') ||
    (!!S.range && [ui.rotaWeek, ui.hoursWeek].some(w => w < S.range[0] || addDays(w, 6) > S.range[1]));
  // Runs a manager change, then reloads. Errors show in the open form, or as a toast.
  async function act(fn, args, o = {}) {
    const say = m => { const el = o.el && $(o.el); if (el) el.textContent = m; else toast(m); };
    let r;
    try { r = await API.manager(fn, args); } catch (e) { say(errText(e.code)); return null; }
    if (r && r.ok === false) { say((o.errs && o.errs[r.error]) || t('eServer')); return r; }
    if (!o.keep) { ui.open = null; R.closeModal(); }
    if (o.ok) toast(o.ok);
    await load(); render();
    return r;
  }
  const mustBanner = here => API.me() && API.me().mustChange
    ? `<p class="notice">${here ? t('mustChangeHere') : `${t('mustChange')} <a href="#staff-settings">${t('changePw')}</a>`}</p>` : '';
  const errBox = code => `<div class="today-box" style="margin-top:28px"><p class="fine" style="margin:0">${errText(code)}</p><div class="m-actions" style="margin-top:12px"><button type="button" class="btn btn--small" data-s="retry">${t('retry')}</button></div></div>`;

  const ui = { tab: 'bookings', rotaWeek: weekOf(today()), hoursWeek: weekOf(today()), open: null };
  R.toast = msg => toast(msg);
  // Who looks after a table: everyone assigned to it, marked if they're on the rota that day
  R.coverFor = (table, k) => team().filter(p => (p.tables || []).includes(table)).map(p => ({ name: p.name, on: !!shiftOf(p.id, k) }));
  const person = id => S.staff.find(p => p.id === id);
  const roleName = r => L().roles[r] || r;
  const shiftOf = (pid, k) => S.shifts.find(x => x.staff === pid && x.date === k);
  const isMissing = p => !p.out && Date.now() - p.in >= 16 * H;
  const openPunch = pid => S.punches.find(p => p.staff === pid && !p.out && !isMissing(p));
  const byRole = list => list.slice().sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) || a.name.localeCompare(b.name));

  /* =========================================================
     Google Sheet: the database sends each clock-in and clock-out itself.
     rowFor builds the same rows for the spreadsheet download.
     ========================================================= */
  const sheetOn = () => !!S.sheet;
  function rowFor(p) {
    const k = bizKey(p.in), who = person(p.staff) || { name: '?', role: '' }, sh = shiftOf(p.staff, k);
    const onsite = p.out ? Math.round((p.out - p.in) / 60000) : null;
    return {
      id: p.id, week: weekOf(k), date: k, staff: who.name, role: D.en.roles[who.role] || who.role,
      clockIn: clock(p.in), clockOut: p.out ? clock(p.out) : '',
      onsite: onsite == null ? '' : +(onsite / 60).toFixed(2), breakMin: onsite != null && onsite > BREAK_AFTER ? BREAK_MIN : 0,
      paid: onsite == null ? '' : +(paidMin(onsite) / 60).toFixed(2), scheduled: sh ? +(paidMin(sh.e - sh.s) / 60).toFixed(2) : 0,
      late: sh ? Math.max(0, minOf(p.in, k) - sh.s) : '', notes: [p.note, sh ? '' : 'Not on rota', isMissing(p) ? 'No clock-out' : ''].filter(Boolean).join('; '),
    };
  }
  let toastT;
  function toast(msg) {
    let el = $('#stoast');
    if (!el) { el = document.createElement('div'); el.id = 'stoast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg; el.classList.add('is-on');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('is-on'), 2600);
  }

  /* =========================================================
     Rota
     ========================================================= */
  function renderRota() {
    const el = $('#tab-rota'), wk = ui.rotaWeek, td = today();
    const days = [...Array(7)].map((_, i) => addDays(wk, i));
    const cov = days.map(k => {
      const on = S.shifts.filter(x => x.date === k), by = {};
      on.forEach(x => { by[x.role] = (by[x.role] || 0) + 1; });
      return { n: on.length, short: Object.keys(NEED).filter(r => (by[r] || 0) < NEED[r]).map(r => `${roleName(r)} ${by[r] || 0}/${NEED[r]}`) };
    });
    let html = `<div class="tool-bar"><h2>${t('rota')}</h2>
      <div class="daynav"><button type="button" data-s="rw" data-n="-7" aria-label="${t('prevWeek')}">&lsaquo;</button><strong>${t('weekOf', { d: dayLong(wk) })}</strong><button type="button" data-s="rw" data-n="7" aria-label="${t('nextWeek')}">&rsaquo;</button></div>
      <div class="tool-actions"><button type="button" class="btn btn--small" data-s="rw" data-n="0">${t('thisWeek')}</button><button type="button" class="btn btn--small" data-s="rcopy">${t('copyLast')}</button></div></div>
      <p class="tool-hint">${t('rotaHint', { b: BREAK_MIN })}</p>
      <div class="rota-scroll"><table class="rota"><thead><tr><th scope="col" class="r-name">${t('staff')}</th>`;
    days.forEach((k, i) => {
      html += `<th scope="col" class="${k === td ? 'is-today' : ''}"><span>${dayShort(k)}</span><small>${t('nOn', { n: cov[i].n })}</small>${cov[i].short.length ? `<em class="r-short">${t('short')} ${cov[i].short.map(esc).join(', ')}</em>` : `<em class="r-ok">${t('covered')}</em>`}</th>`;
    });
    html += `<th scope="col" class="r-tot">${t('hoursCol')}</th></tr></thead><tbody>`;
    byRole(team()).forEach(p => {
      let tot = 0;
      html += `<tr><th scope="row" class="r-name"><span class="r-dot" style="--c:${ROLE_COL[p.role]}"></span>${esc(p.name)}<small>${roleName(p.role)}</small></th>`;
      days.forEach(k => {
        const sh = shiftOf(p.id, k);
        if (sh) tot += paidMin(sh.e - sh.s);
        html += `<td class="${k === td ? 'is-today' : ''}"><button type="button" class="rcell" data-s="rc" data-p="${p.id}" data-k="${k}" aria-label="${esc(p.name)}, ${dayLong(k)}: ${sh ? hm(sh.s) + '–' + hm(sh.e) : t('off')}">${sh ? `<span class="shift" style="--c:${ROLE_COL[sh.role] || ROLE_COL[p.role]}">${hm(sh.s)}–${hm(sh.e)}</span>` : `<span class="off">${t('off')}</span>`}</button></td>`;
      });
      html += `<td class="r-tot${tot / 60 > WEEK_LIMIT ? ' is-over' : ''}" title="${tot / 60 > WEEK_LIMIT ? esc(t('fWeek')) : ''}">${hrs(tot)}</td></tr>`;
    });
    html += '</tbody></table></div>';
    if (!team().length) html += `<p class="notice">${t('teamEmptyRota')} <a href="#staff-team">${t('team')}</a></p>`;
    const on = S.shifts.filter(x => x.date === td).sort((a, b) => a.s - b.s);
    html += `<div class="today-box"><h3>${t('workingToday', { d: dayLong(td) })}</h3>` + (on.length
      ? '<ul class="today-list">' + on.map(x => {
          const p = person(x.staff), op = openPunch(x.staff);
          return `<li><span class="r-dot" style="--c:${ROLE_COL[x.role]}"></span><b>${esc(p ? p.name : '?')}</b><span>${roleName(x.role)}</span><span class="num">${hm(x.s)}–${hm(x.e)}</span><span class="${op ? 'st-in' : 'st-out'}">${op ? t('inSince', { t: clock(op.in) }) : t('notIn')}</span></li>`;
        }).join('') + '</ul>'
      : `<p class="fine">${t('nobodyRota')}</p>`) + '</div>';
    el.innerHTML = mustBanner() + html;
  }

  function shiftEditor(pid, k) {
    const p = person(pid), sh = shiftOf(pid, k);
    const def = TPL.find(x => x.k === (p.role === 'kitchen' ? 'kitchen' : p.role === 'dj' ? 'dj' : 'early'));
    const s0 = sh ? sh.s : def.s, e0 = sh ? sh.e : def.e;
    R.openModal(`<h3 id="mTitle">${esc(p.name)}, ${dayLong(k)}</h3><p>${roleName(p.role)}${sh ? '' : '. ' + t('newShift')}</p>
      <div class="tpls">${TPL.map(x => `<button type="button" class="chip" data-s="tpl" data-a="${x.s}" data-b="${x.e}">${L().tpl[x.k]}<small>${hm(x.s)}–${hm(x.e)}</small></button>`).join('')}</div>
      <div class="field-row"><div class="field"><label for="eS">${t('start')}</label><input type="time" id="eS" value="${hm(s0)}" step="900"></div><div class="field"><label for="eE">${t('end')}</label><input type="time" id="eE" value="${hm(e0)}" step="900"></div></div>
      <div class="field"><label for="eW">${t('who')}</label><select id="eW">${byRole(team()).map(x => `<option value="${x.id}"${x.id === pid ? ' selected' : ''}>${esc(x.name)}, ${roleName(x.role)}</option>`).join('')}</select></div>
      <p class="fine" id="ePaid"></p><p class="form-msg" id="eMsg" role="alert"></p>
      <div class="m-actions"><button type="button" class="btn btn--primary" data-s="sh-save" data-p="${pid}" data-k="${k}">${t('saveShift')}</button>${sh ? `<button type="button" class="btn" data-s="sh-del" data-p="${pid}" data-k="${k}">${t('removeShift')}</button>` : ''}</div>`);
    ui.open = { type: 'shift', pid, k };
    shiftPreview();
  }
  function shiftTimes() {
    const s = toMin($('#eS') && $('#eS').value); let e = toMin($('#eE') && $('#eE').value);
    if (s == null || e == null) return null;
    if (e <= s) e += 1440;
    return { s, e };
  }
  function shiftPreview() {
    if (!ui.open || ui.open.type !== 'shift') return;
    const tm = shiftTimes(), who = $('#eW') ? $('#eW').value : ui.open.pid;
    $('#ePaid').textContent = tm ? ((tm.e - tm.s) > BREAK_AFTER ? t('paidLine', { h: hrs(paidMin(tm.e - tm.s)), b: BREAK_MIN }) : t('paidShort', { h: hrs(tm.e - tm.s) })) : '';
    const clash = who !== ui.open.pid && shiftOf(who, ui.open.k);
    $('#eMsg').textContent = clash ? t('replaceWarn', { name: person(who).name }) : '';
  }
  async function shiftSave(pid, k) {
    const tm = shiftTimes();
    if (!tm) { $('#eMsg').textContent = t('badTime'); return; }
    await act('rise_shift_save', { p_staff: $('#eW').value, p_day: k, p_start: tm.s, p_end: tm.e, p_orig: pid }, { ok: t('shiftSaved'), el: '#eMsg', errs: { time: t('badTime') } });
  }

  /* =========================================================
     Clock in / out
     ========================================================= */
  function renderClock() {
    const el = $('#tab-clock'), td = today();
    const ppl = team().sort((a, b) => {
      const sa = shiftOf(a.id, td), sb = shiftOf(b.id, td);
      if (!!sa !== !!sb) return sa ? -1 : 1;
      return ((sa ? sa.s : 0) - (sb ? sb.s : 0)) || a.name.localeCompare(b.name);
    });
    const inNow = S.punches.filter(p => !p.out && !isMissing(p)).sort((a, b) => a.in - b.in);
    el.innerHTML = (API.isKiosk() ? `<p class="fine" style="margin-top:18px">${t('kioskHint')} <a href="#staff-login">${t('mgrSignIn')}</a></p>` : mustBanner()) +
      `<div class="kiosk-top"><div><p class="k-time" id="kTime"></p><p class="k-date">${dayLong(keyOf(Date.now()))}</p></div><p class="k-sync${sheetOn() ? ' is-on' : ''}">${sheetOn() ? t('sheetOn') : t('sheetOff')}</p></div>
      <h2 class="k-h">${t('tapName')}</h2>
      ${ppl.length ? `<div class="kgrid">${ppl.map(p => {
        const sh = shiftOf(p.id, td), op = openPunch(p.id);
        return `<button type="button" class="kbtn${op ? ' is-in' : ''}" data-s="kpick" data-p="${p.id}"><span class="k-name">${esc(p.name)}</span><span class="k-role">${roleName(p.role)}</span><span class="k-shift num">${sh ? hm(sh.s) + '–' + hm(sh.e) : t('notOnRota')}</span><span class="k-state">${p.hasPin === false ? t('pinNone') : op ? t('inSince', { t: clock(op.in) }) : t('notIn')}</span></button>`;
      }).join('')}</div>` : `<p class="fine">${t('noTeam')}</p>`}
      <div class="today-box"><h3>${t('onNow')}</h3>${inNow.length ? '<ul class="today-list">' + inNow.map(p => {
        const who = person(p.staff) || { name: '?', role: 'bar' };
        return `<li><span class="r-dot" style="--c:${ROLE_COL[who.role]}"></span><b>${esc(who.name)}</b><span>${roleName(who.role)}</span><span class="st-in">${t('inSince', { t: clock(p.in) })}</span><span class="num">${dur((Date.now() - p.in) / 60000)}</span></li>`;
      }).join('') + '</ul>' : `<p class="fine">${t('nobodyIn')}</p>`}</div>`;
    tick();
  }
  function tick() {
    const el = $('#kTime'); if (!el) return;
    const d = bkk();
    el.innerHTML = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}<small>:${pad(d.getUTCSeconds())}</small>`;
  }
  let pinBuf = '';
  function pinPad(pid) {
    const p = person(pid), op = openPunch(pid);
    pinBuf = '';
    ui.open = { type: 'pin', pid };
    R.openModal(`<div class="pin"><h3 id="mTitle">${t('hi', { name: esc(p.name) })}</h3><p>${op ? t('pinOut') : t('pinIn')}</p>
      <div class="pin-dots" id="pinDots" aria-hidden="true"><i></i><i></i><i></i><i></i></div><p class="form-msg" id="pinMsg" role="alert"></p>
      <div class="pin-pad">${[1,2,3,4,5,6,7,8,9].map(n => `<button type="button" data-s="pk" data-n="${n}">${n}</button>`).join('')}<span></span><button type="button" data-s="pk" data-n="0">0</button><button type="button" data-s="pdel" aria-label="${t('del')}">&#9003;</button></div></div>`);
  }
  let pinBusy = false;
  function pinKey(n) {
    if (!ui.open || ui.open.type !== 'pin' || pinBusy || pinBuf.length >= 4) return;
    pinBuf += n;
    $$('#pinDots i').forEach((d, i) => d.classList.toggle('on', i < pinBuf.length));
    $('#pinMsg').textContent = '';
    if (pinBuf.length === 4) punch(ui.open.pid, pinBuf);
  }
  function pinWrong(msg) {
    const m = $('#pinMsg'); if (m) m.textContent = msg;
    const dots = $('#pinDots');
    if (dots) { dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake'); }
    setTimeout(() => { pinBuf = ''; $$('#pinDots i').forEach(d => d.classList.remove('on')); }, 450);
  }
  async function punch(pid, pin) {
    const p = person(pid);
    pinBusy = true;
    let r;
    try { r = await API.device('rise_clock_punch', { p_staff: pid, p_pin: pin }); }
    catch (e) { r = { ok: false, error: e.code || 'server' }; }
    pinBusy = false;
    if (!ui.open || ui.open.type !== 'pin') return;
    if (!r.ok) {
      pinWrong(r.error === 'pin' ? t('ePinLeft', { n: r.left }) : r.error === 'locked' ? t('eLockedPin')
        : r.error === 'just' ? t('eJust', { t: clock(r.in) }) : r.error === 'nopin' ? t('eNoPin') : errText(r.error));
      return;
    }
    const name = esc(p ? p.name : r.name), out = r.action === 'out';
    const title = out ? t('outAt', { t: clock(r.out) }) : t('inAt', { t: clock(r.in) });
    const sub = out ? t('outSub', { d: dur((r.out - r.in) / 60000), name }) : t('inSub', { name });
    const token = {};
    ui.open = { type: 'done', token };
    $('#mBody').innerHTML = `<div class="pin"><div class="tick" style="margin:0 auto 16px" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#0A0E20" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
      <h3 id="mTitle">${title}</h3><p>${sub}</p><p class="fine">${sheetOn() ? t('sentSheet') : t('savedSys')}</p>
      <button type="button" class="btn btn--primary btn--block" data-s="mclose">${t('done')}</button></div>`;
    $('#mBody [data-s="mclose"]').focus();
    load().then(render);
    setTimeout(() => { if (ui.open && ui.open.token === token && !$('#modal').hidden) { ui.open = null; R.closeModal(); } }, 4000);
  }

  /* =========================================================
     Hours
     ========================================================= */
  function weekData(wk) {
    const days = [...Array(7)].map((_, i) => addDays(wk, i)), now = Date.now();
    const rows = byRole(S.staff.filter(p => p.active !== false || S.punches.some(x => x.staff === p.id && weekOf(bizKey(x.in)) === wk))).map(p => {
      const cells = days.map(k => {
        const ps = S.punches.filter(x => x.staff === p.id && bizKey(x.in) === k).sort((a, b) => a.in - b.in);
        const sh = shiftOf(p.id, k), flags = new Set();
        let paid = 0;
        ps.forEach(x => {
          if (isMissing(x)) flags.add('missing');
          else { if (!x.out) flags.add('live'); paid += paidMin(((x.out || now) - x.in) / 60000); }
          if (sh && minOf(x.in, k) > sh.s + LATE_GRACE) flags.add('late');
          if (!sh) flags.add('norota');
        });
        if (paid > DAY_LIMIT * 60 + OT_GRACE) flags.add('over');
        if (sh && !ps.length && epoch(k, sh.e) < now) flags.add('noshow');
        return { k, ps, sh, paid, sched: sh ? paidMin(sh.e - sh.s) : 0, flags };
      });
      const paid = cells.reduce((a, c) => a + c.paid, 0), sched = cells.reduce((a, c) => a + c.sched, 0);
      return { p, cells, paid, sched, over: paid > WEEK_LIMIT * 60 + OT_GRACE };
    });
    return { days, rows };
  }
  const FLAG_KEYS = ['late', 'over', 'missing', 'norota', 'noshow', 'live'];
  const flagLabel = f => ({ late: t('fLate'), over: t('fOver'), missing: t('fMissing'), norota: t('fNorota'), noshow: t('fNoshow'), live: t('fLive') }[f]);
  const flagDots = set => set.size ? `<span class="flags">${FLAG_KEYS.filter(f => set.has(f)).map(f => `<i class="f-${f}" title="${esc(flagLabel(f))}"></i>`).join('')}</span>` : '';

  function renderHours() {
    const el = $('#tab-hours'), wk = ui.hoursWeek, td = today();
    const { days, rows } = weekData(wk);
    const totPaid = rows.reduce((a, r) => a + r.paid, 0), totSched = rows.reduce((a, r) => a + r.sched, 0);
    const late = rows.reduce((a, r) => a + r.cells.filter(c => c.flags.has('late')).length, 0);
    const miss = rows.reduce((a, r) => a + r.cells.filter(c => c.flags.has('missing')).length, 0);
    let html = `<div class="tool-bar"><h2>${t('hours')}</h2>
      <div class="daynav"><button type="button" data-s="hw" data-n="-7" aria-label="${t('prevWeek')}">&lsaquo;</button><strong>${t('weekOf', { d: dayLong(wk) })}</strong><button type="button" data-s="hw" data-n="7" aria-label="${t('nextWeek')}">&rsaquo;</button></div>
      <div class="tool-actions"><button type="button" class="btn btn--small${sheetOn() ? ' btn--primary' : ''}" data-s="hsend">${t('sendWeek')}</button><button type="button" class="btn btn--small" data-s="hcsv">${t('download')}</button></div></div>
      <div class="stats"><div class="stat"><b>${hrs(totPaid)}</b><span>${t('hWorked')}</span></div><div class="stat"><b>${hrs(totSched)}</b><span>${t('hSched')}</span></div><div class="stat"><b>${late}</b><span>${t('hLate')}</span></div><div class="stat"><b>${miss}</b><span>${t('hMissing')}</span></div></div>
      <p class="tool-hint">${t('tapRow')} <span class="k-sync${sheetOn() ? ' is-on' : ''}" style="margin-left:6px">${sheetOn() ? t('sheetOn') : t('sheetOff')}</span></p>
      <div class="hours-scroll"><table class="hours-t"><thead><tr><th scope="col" class="r-name">${t('staff')}</th>`;
    days.forEach(k => { html += `<th scope="col" class="${k === td ? 'is-today' : ''}">${dayShort(k)}</th>`; });
    html += `<th scope="col" class="r-tot">${t('total')}</th><th scope="col" class="r-tot">${t('sched')}</th><th scope="col" class="r-tot">${t('diff')}</th></tr></thead><tbody>`;
    rows.forEach(r => {
      const diff = r.paid - r.sched, openRow = ui.hoursOpen === r.p.id;
      html += `<tr class="h-row${openRow ? ' is-open' : ''}" data-s="hrow" data-p="${r.p.id}" tabindex="0" aria-expanded="${openRow}"><th scope="row" class="r-name"><span class="r-dot" style="--c:${ROLE_COL[r.p.role]}"></span>${esc(r.p.name)}<small>${roleName(r.p.role)}</small></th>`;
      r.cells.forEach(c => { html += `<td class="${c.k === td ? 'is-today' : ''}">${c.paid ? hrs(c.paid) : (c.sh ? '<span class="dim">–</span>' : '')}${flagDots(c.flags)}</td>`; });
      html += `<td class="r-tot${r.over ? ' is-over' : ''}" title="${r.over ? esc(t('fWeek')) : ''}">${hrs(r.paid)}</td><td class="r-tot dim">${hrs(r.sched)}</td><td class="r-tot ${diff < -30 ? 'neg' : diff > 30 ? 'pos' : 'dim'}">${diff >= 0 ? '+' : ''}${hrs(diff)}</td></tr>`;
      if (openRow) {
        const lines = r.cells.filter(c => c.ps.length || c.flags.has('noshow'));
        html += `<tr class="h-detail"><td colspan="${days.length + 4}"><table class="plist"><thead><tr><th>${t('date')}</th><th>${t('in')}</th><th>${t('out')}</th><th>${t('paid')}</th><th></th><th></th></tr></thead><tbody>` +
          lines.map(c => c.ps.length ? c.ps.map(x => {
            const pm = isMissing(x) ? null : paidMin(((x.out || Date.now()) - x.in) / 60000);
            const fl = new Set([...c.flags].filter(f => f !== 'over' || pm > DAY_LIMIT * 60 + OT_GRACE));
            return `<tr><td>${dayLong(c.k)}</td><td class="num">${clock(x.in)}</td><td class="num">${x.out ? clock(x.out) : (isMissing(x) ? `<span class="neg">${t('fMissing')}</span>` : `<span class="st-in">${t('fLive')}</span>`)}</td><td class="num">${pm == null ? '' : hrs(pm)}</td><td>${[...fl].filter(f => f !== 'live' && f !== 'missing').map(flagLabel).join(', ')}</td><td><button type="button" class="btn btn--small" data-s="pfix" data-id="${x.id}">${t('fix')}</button></td></tr>`;
          }).join('') : `<tr><td>${dayLong(c.k)}</td><td colspan="3" class="dim">${t('fNoshow')}</td><td></td><td><button type="button" class="btn btn--small" data-s="padd" data-p="${r.p.id}" data-k="${c.k}">${t('addTimes')}</button></td></tr>`).join('') +
          '</tbody></table></td></tr>';
      }
    });
    html += `</tbody></table></div>
      <ul class="flag-key">${FLAG_KEYS.map(f => `<li><i class="fk f-${f}"></i>${flagLabel(f)}</li>`).join('')}</ul>
      <p class="fine">${t('hoursNote', { b: BREAK_MIN })}</p>`;
    el.innerHTML = mustBanner() + html;
  }

  function punchEditor(rec, pid, k) {
    const p = person(rec ? rec.staff : pid), day = rec ? bizKey(rec.in) : k, sh = shiftOf(p.id, day);
    ui.open = { type: 'punch', id: rec ? rec.id : null, pid: p.id, k: day };
    R.openModal(`<h3 id="mTitle">${t('fixT', { name: esc(p.name) })}</h3><p>${t('fixP', { d: dayLong(day) })}</p>
      <div class="field-row"><div class="field"><label for="pI">${t('in')}</label><input type="time" id="pI" value="${rec ? clock(rec.in) : (sh ? hm(sh.s) : '')}"></div><div class="field"><label for="pO">${t('out')}</label><input type="time" id="pO" value="${rec && rec.out ? clock(rec.out) : (rec ? '' : (sh ? hm(sh.e) : ''))}"></div></div>
      <p class="form-msg" id="pMsg" role="alert"></p>
      <div class="m-actions"><button type="button" class="btn btn--primary" data-s="psave">${t('save')}</button></div>`);
  }
  async function punchSave() {
    const o = ui.open, iMin = toMin($('#pI').value), oMin = toMin($('#pO').value);
    if (iMin == null) { $('#pMsg').textContent = t('badTime'); return; }
    const im = iMin < 6 * 60 ? iMin + 1440 : iMin, inMs = epoch(o.k, im);
    let outMs = null;
    if (oMin != null) { let om = oMin; while (om <= im) om += 1440; outMs = epoch(o.k, om); }
    await act('rise_punch_save', { p_id: o.id, p_staff: o.pid, p_in: inMs, p_out: outMs }, { ok: t('timesSaved'), el: '#pMsg', errs: { future: t('eFuture'), time: t('eTimes') } });
  }

  function csv(wk) {
    const { rows } = weekData(wk);
    const out = [['Week starting', 'Date', 'Staff', 'Role', 'Clock in', 'Clock out', 'On site (h)', 'Break (min)', 'Paid hours', 'Scheduled (h)', 'Late (min)', 'Notes']];
    S.punches.filter(p => weekOf(bizKey(p.in)) === wk).sort((a, b) => a.in - b.in).forEach(p => {
      const r = rowFor(p);
      out.push([r.week, r.date, r.staff, r.role, r.clockIn, r.clockOut, r.onsite, r.breakMin, r.paid, r.scheduled, r.late, r.notes]);
    });
    out.push([]);
    out.push(['Week totals', wk, 'Staff', 'Role', '', '', '', '', 'Paid hours', 'Scheduled (h)', '', 'Notes']);
    rows.forEach(r => out.push(['', '', r.p.name, D.en.roles[r.p.role], '', '', '', '', +(r.paid / 60).toFixed(2), +(r.sched / 60).toFixed(2), '', r.over ? 'Over 48 hours' : '']));
    return '﻿' + out.map(l => l.map(v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
  }
  function downloadCsv(wk) {
    const blob = new Blob([csv(wk)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `rise-timesheet-${wk}.csv`;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    toast(t('downloaded'));
  }

  /* =========================================================
     Team: people, their tables and PINs
     ========================================================= */
  function renderTeam() {
    const el = $('#tab-team'), now = team(), gone = S.staff.filter(p => p.active === false);
    let html = mustBanner() + `<div class="tool-bar"><h2>${t('team')}</h2><div class="tool-actions"><button type="button" class="btn btn--primary btn--small" data-s="tadd">${t('addPerson')}</button></div></div>
      <p class="tool-hint">${t('teamHint')}</p>`;
    html += now.length ? '<ul class="team-list">' + byRole(now).map(p => `<li>
        <span class="r-dot" style="--c:${ROLE_COL[p.role]}"></span>
        <div class="tm-main"><b>${esc(p.name)}</b><span>${roleName(p.role)}</span></div>
        <div class="tm-tables">${(p.tables || []).length ? p.tables.map(x => `<span class="tag">${esc(x)}</span>`).join('') : `<span class="dim">${t('noTables')}</span>`}</div>
        <span class="tm-pin ${p.hasPin ? 'st-in' : 'neg'}">${p.hasPin ? t('pinSet') : t('pinNone')}</span>
        <div class="tm-act"><button type="button" class="btn btn--small" data-s="tedit" data-p="${p.id}">${t('edit')}</button><button type="button" class="btn btn--small${p.hasPin ? '' : ' btn--primary'}" data-s="tpin" data-p="${p.id}">${t('newPin')}</button></div>
      </li>`).join('') + '</ul>'
      : `<div class="today-box"><p class="fine" style="margin:0">${t('teamEmpty')}</p></div>`;
    if (gone.length) {
      html += `<details class="former"><summary>${t('former')} (${gone.length})</summary><ul class="team-list">` + gone.map(p => `<li>
        <span class="r-dot" style="--c:var(--line-2)"></span><div class="tm-main"><b>${esc(p.name)}</b><span>${roleName(p.role)}</span></div><div></div><span></span>
        <div class="tm-act"><button type="button" class="btn btn--small" data-s="treact" data-p="${p.id}">${t('reactivate')}</button></div></li>`).join('') + '</ul></details>';
    }
    el.innerHTML = html;
  }
  function teamEditor(pid) {
    const p = pid ? person(pid) : { name: '', role: 'floor', tables: [] };
    const tables = R.tables ? R.tables() : [];
    ui.open = { type: 'team', pid: pid || null, sel: new Set(p.tables || []) };
    R.openModal(`<h3 id="mTitle">${pid ? t('editPerson', { name: esc(p.name) }) : t('newPerson')}</h3>
      <div class="field"><label for="tN">${t('name')}</label><input id="tN" value="${esc(p.name)}" maxlength="40" autocomplete="off"></div>
      <div class="field"><label for="tR">${t('role')}</label><select id="tR">${ROLE_ORDER.map(r => `<option value="${r}"${r === p.role ? ' selected' : ''}>${roleName(r)}</option>`).join('')}</select></div>
      <div class="field"><span class="lbl">${t('tables')}</span><div class="tchips">${tables.map(x => `<button type="button" class="chip" data-s="ttab" data-t="${esc(x.id)}" aria-pressed="${ui.open.sel.has(x.id)}">${esc(x.id)}<small>${R.lang() === 'th' ? x.cap + ' ที่' : x.cap + ' seats'}</small></button>`).join('')}</div>
        <p class="fine" style="margin-top:4px">${t('tablesHint')}</p></div>
      <p class="form-msg" id="tMsg" role="alert"></p>
      <div class="m-actions"><button type="button" class="btn btn--primary" data-s="tsave">${t('save')}</button>${pid ? `<button type="button" class="btn" data-s="tleft">${t('removePerson')}</button>` : ''}</div>
      ${pid ? `<p class="fine">${t('removeHint')}</p>` : ''}`);
    if (!pid) $('#tN').focus();
  }
  async function teamSave(active) {
    const o = ui.open, name = $('#tN').value.trim();
    if (!name) { $('#tMsg').textContent = t('eName'); return; }
    let r;
    try { r = await API.manager('rise_staff_save', { p_id: o.pid, p_name: name, p_role: $('#tR').value, p_tables: [...o.sel], p_active: active }); }
    catch (e) { $('#tMsg').textContent = errText(e.code); return; }
    if (!r.ok) { $('#tMsg').textContent = r.error === 'name' ? t('eName') : t('eServer'); return; }
    if (!o.pid) await newPin(r.id, name);      // a new person gets their PIN straight away
    else { ui.open = null; R.closeModal(); toast(active ? t('personSaved') : t('personLeft')); }
    await load(); render();
  }
  async function newPin(pid, nameArg) {
    const p = person(pid), name = nameArg || (p ? p.name : '');
    let r;
    try { r = await API.manager('rise_staff_pin', { p_staff: pid }); } catch (e) { toast(errText(e.code)); return; }
    if (!r.ok) { toast(t('eServer')); return; }
    ui.open = { type: 'pinshow' };
    R.openModal(`<h3 id="mTitle">${t('pinT', { name: esc(name) })}</h3><p class="pin-big num">${esc(r.pin)}</p><p>${t('pinP', { name: esc(name) })}</p>
      <div class="m-actions"><button type="button" class="btn btn--primary" data-s="mclose">${t('done')}</button></div>`);
  }

  /* =========================================================
     Settings: online bookings, tablet, managers, sheet, password
     ========================================================= */
  const SET = { me: null, mgrs: [], meId: null, kiosks: 0 };
  async function renderSettings() {
    const el = $('#tab-settings');
    if (!SET.me) el.innerHTML = `<p class="fine" style="margin-top:28px">${t('loading')}</p>`;
    try {
      const [me, m] = await Promise.all([API.manager('rise_me', {}), API.manager('rise_managers', {})]);
      if (me.ok) { SET.me = me; API.update({ mustChange: me.mustChange, name: me.name }); }
      SET.mgrs = m.managers || []; SET.meId = m.me; SET.kiosks = m.kiosks || 0;
    } catch (e) { if (!SET.me) { el.innerHTML = errBox(e.code); return; } }
    if (ui.tab !== 'settings' || !SET.me) return;
    const me = SET.me, live = me.mode === 'request';
    el.innerHTML = mustBanner(true) + `<div class="tool-bar"><h2>${t('settings')}</h2><div class="tool-actions"><button type="button" class="btn btn--small" data-s="signout">${t('signOut')}</button></div></div>
      <div class="set-grid">
        <section class="set-card"><h3>${t('online')}</h3>
          <p class="set-now"><span class="k-sync${live ? ' is-on' : ''}">${t('modeNow', { m: live ? t('modeRequest') : t('modePreview') })}</span></p>
          <p class="fine">${live ? t('modeRequestD') : t('modePreviewD')}</p>
          <div class="m-actions" style="margin-top:12px">${live
            ? `<button type="button" class="btn btn--small" data-s="mode" data-m="preview">${t('goPreview')}</button>`
            : `<button type="button" class="btn btn--primary btn--small" data-s="mode" data-m="request">${t('goLive')}</button>`}</div>
          <p class="fine">${t('depositSoon')}</p>
        </section>
        <section class="set-card"><h3>${t('tablet')}</h3><p class="fine" style="margin-top:0">${t('tabletP')}</p>
          <p class="fine">${t('tabletsN', { n: SET.kiosks })}</p>
          <div class="m-actions" style="margin-top:12px"><button type="button" class="btn btn--primary btn--small" data-s="mkkiosk">${t('makeTablet')}</button>${SET.kiosks ? `<button type="button" class="btn btn--small" data-s="rskiosk">${t('resetTablets')}</button>` : ''}</div>
        </section>
        <section class="set-card"><h3>${t('managers')}</h3>
          <ul class="mgr-list">${SET.mgrs.map(m => `<li><div><b>${esc(m.name || m.email)}</b><span>${esc(m.email)}${m.id === SET.meId ? ' · ' + t('you') : m.pending ? ' · ' + t('pending') : ''}</span></div>${m.id === SET.meId ? '' : `<div class="tm-act"><button type="button" class="btn btn--small" data-s="mreset" data-e="${esc(m.email)}" data-n="${esc(m.name)}">${t('resetPw')}</button><button type="button" class="btn btn--small" data-s="mdel" data-id="${m.id}" data-e="${esc(m.email)}">${t('removeMgr')}</button></div>`}</li>`).join('')}</ul>
          <div class="m-actions"><button type="button" class="btn btn--small" data-s="madd">${t('addMgr')}</button></div>
        </section>
        <section class="set-card"><h3>${t('sheet')}</h3><p class="set-now"><span class="k-sync${me.sheet ? ' is-on' : ''}">${me.sheet ? t('sheetOn') : t('sheetOffShort')}</span></p><p class="fine">${me.sheet ? t('sheetOnP') : t('sheetOffP')}</p></section>
        <section class="set-card"><h3>${t('account')}</h3><p class="fine" style="margin-top:0">${t('signedInAs', { e: esc(me.email) })}</p>
          <form id="pwForm" novalidate style="margin-top:14px">
            <div class="field"><label for="pwOld">${t('oldPw')}</label><input id="pwOld" type="password" autocomplete="current-password"></div>
            <div class="field"><label for="pwNew">${t('newPw')}</label><input id="pwNew" type="password" autocomplete="new-password" minlength="8"></div>
            <p class="form-msg" id="pwMsg" role="alert"></p>
            <button type="submit" class="btn btn--primary btn--small">${t('changePw')}</button>
          </form>
        </section>
      </div>`;
  }
  async function changePassword() {
    const msg = $('#pwMsg'), oldP = $('#pwOld').value, newP = $('#pwNew').value;
    if (newP.length < 8) { msg.textContent = t('eShort'); return; }
    let r;
    try { r = await API.manager('rise_password', { p_old: oldP, p_new: newP }); } catch (e) { msg.textContent = errText(e.code); return; }
    if (!r.ok) { msg.textContent = r.error === 'old' ? t('eOld') : r.error === 'short' ? t('eShort') : t('eServer'); return; }
    API.update({ mustChange: false }); SET.me = null;
    toast(t('pwSaved')); render();
  }
  function managerForm(email, name) {
    ui.open = { type: 'mgr' };
    R.openModal(`<h3 id="mTitle">${t('addMgr')}</h3>
      <div class="field"><label for="mE">${t('mgrEmail')}</label><input id="mE" type="email" inputmode="email" autocomplete="off" value="${esc(email || '')}"></div>
      <div class="field"><label for="mN">${t('mgrName')}</label><input id="mN" maxlength="60" autocomplete="off" value="${esc(name || '')}"></div>
      <p class="form-msg" id="mMsg" role="alert"></p>
      <div class="m-actions"><button type="button" class="btn btn--primary" data-s="madd-ok">${t('create')}</button></div>`);
  }
  async function managerCreate(email, name, msgSel) {
    let r;
    try { r = await API.manager('rise_manager_add', { p_email: email, p_name: name }); }
    catch (e) { const el = msgSel && $(msgSel); if (el) el.textContent = errText(e.code); else toast(errText(e.code)); return; }
    if (!r.ok) { const el = msgSel && $(msgSel); if (el) el.textContent = t('eEmail'); else toast(t('eEmail')); return; }
    ui.open = { type: 'mgrpw' };
    R.openModal(`<h3 id="mTitle">${t('mgrPwT', { e: esc(r.email) })}</h3><p class="pin-big num" style="font-size:2rem;letter-spacing:.08em">${esc(r.password)}</p><p>${t('mgrPwP2')}</p>
      <div class="m-actions"><button type="button" class="btn btn--primary" data-s="mclose">${t('done')}</button></div>`);
    SET.me = null; render();
  }

  /* =========================================================
     Sign-in
     ========================================================= */
  function renderLogin() {
    const el = $('#tab-login');
    if (el.dataset.lang === R.lang() && el.innerHTML) return;      // keep what's typed
    el.dataset.lang = R.lang();
    el.innerHTML = `<div class="login-card"><h2>${t('login')}</h2><p class="fine" style="margin-top:0">${t('loginP')}</p>
      <form id="loginForm" novalidate>
        <div class="field"><label for="lgE">${t('email')}</label><input id="lgE" type="email" autocomplete="username" inputmode="email"></div>
        <div class="field"><label for="lgP">${t('password')}</label><input id="lgP" type="password" autocomplete="current-password"></div>
        <p class="form-msg" id="lgMsg" role="alert"></p>
        <button type="submit" class="btn btn--primary btn--block" id="lgBtn">${t('signIn')}</button>
      </form>
      ${API.isKiosk() ? `<p class="fine"><a href="#staff-clock">${t('backToClock')}</a></p>` : ''}</div>`;
  }
  async function login() {
    const email = $('#lgE').value.trim(), pw = $('#lgP').value, btn = $('#lgBtn'), msg = $('#lgMsg');
    if (!email || !pw) { msg.textContent = t('eFill'); return; }
    btn.disabled = true; btn.textContent = t('signingIn'); msg.textContent = '';
    let r;
    try { r = await API.call('rise_login', { p_email: email, p_password: pw }); } catch (e) { r = { ok: false, error: e.code }; }
    btn.disabled = false; btn.textContent = t('signIn');
    if (!r.ok) { msg.textContent = r.error === 'bad' ? t('eBad') : r.error === 'locked' ? t('eLocked') : errText(r.error); return; }
    $('#tab-login').innerHTML = '';
    S.ok = false; SET.me = null;
    location.hash = r.mustChange ? '#staff-settings' : '#staff';
    API.signIn({ token: r.token, name: r.name, email: r.email, mustChange: r.mustChange });
  }

  /* =========================================================
     Tabs: managers see everything, the tablet sees clock-in only
     ========================================================= */
  const TABS = ['bookings', 'rota', 'clock', 'hours', 'team', 'settings'];
  const allowed = () => !API ? [] : API.isManager() ? TABS : API.hasDevice() ? ['clock'] : [];
  function syncTab() {
    const h = location.hash;
    if (!h.startsWith('#staff')) return;
    const want = h === '#staff' ? 'bookings' : h.replace('#staff-', ''), ok = allowed();
    ui.tab = want === 'login' && !API.isManager() ? 'login' : ok.includes(want) ? want : ok.length ? ok[0] : 'login';
    [...TABS, 'login'].forEach(x => { const el = $('#tab-' + x); if (el) el.hidden = x !== ui.tab; });
    $$('.stabs [data-tab]').forEach(b => { b.hidden = !ok.includes(b.dataset.tab); b.setAttribute('aria-selected', String(b.dataset.tab === ui.tab)); });
    const nav = $('.stabs'); if (nav) nav.hidden = ok.length < 2;
    render();
  }
  async function render() {
    if (!location.hash.startsWith('#staff')) return;
    const tab = ui.tab;
    if (tab === 'login') { renderLogin(); return; }
    if (tab === 'settings') { renderSettings(); return; }
    if (tab === 'bookings') {
      if (R.renderStaff) R.renderStaff();
      if (needLoad()) load().then(() => { if (ui.tab === 'bookings' && R.renderStaff) R.renderStaff(); });
      return;
    }
    const el = $('#tab-' + tab);
    if (needLoad()) {
      if (!S.ok && el) el.innerHTML = `<p class="fine" style="margin-top:28px">${t('loading')}</p>`;
      await load();
      if (ui.tab !== tab) return;
    }
    if (!S.ok) { if (el) el.innerHTML = errBox(S.err); return; }
    ({ rota: renderRota, clock: renderClock, hours: renderHours, team: renderTeam })[tab]();
  }
  window.addEventListener('hashchange', syncTab);
  R.onLang.push(render);
  if (API) API.onChange(() => { S.ok = false; SET.me = null; syncTab(); });

  /* =========================================================
     Events
     ========================================================= */
  const confirmBox = (title, body, okAct, okLabel, data = '') => {
    R.openModal(`<h3 id="mTitle">${title}</h3><p>${body}</p><p class="form-msg" id="cMsg" role="alert"></p>
      <div class="m-actions"><button type="button" class="btn btn--primary" data-s="${okAct}" ${data}>${okLabel}</button><button type="button" class="btn" data-s="mclose">${t('cancel')}</button></div>`);
  };
  $('#staff').addEventListener('click', async e => {
    const b = e.target.closest('[data-s]'); if (!b) return;
    const a = b.dataset.s;
    if (a === 'retry') { S.err = null; SET.me = null; render(); }
    else if (a === 'rw') { const n = +b.dataset.n; ui.rotaWeek = n ? addDays(ui.rotaWeek, n) : weekOf(today()); render(); }
    else if (a === 'rc') shiftEditor(b.dataset.p, b.dataset.k);
    else if (a === 'rcopy') {
      ui.open = { type: 'copy' };
      confirmBox(t('copyT'), t('copyP', { d: dayLong(ui.rotaWeek) }), 'rcopy-ok', t('copyBtn'));
    }
    else if (a === 'kpick') {
      const p = person(b.dataset.p);
      if (p && p.hasPin === false) { toast(t('eNoPin')); return; }
      pinPad(b.dataset.p);
    }
    else if (a === 'hw') { ui.hoursWeek = addDays(ui.hoursWeek, +b.dataset.n); render(); }
    else if (a === 'hrow') { ui.hoursOpen = ui.hoursOpen === b.dataset.p ? null : b.dataset.p; renderHours(); }
    else if (a === 'pfix') { e.stopPropagation(); punchEditor(S.punches.find(x => x.id === b.dataset.id)); }
    else if (a === 'padd') { e.stopPropagation(); punchEditor(null, b.dataset.p, b.dataset.k); }
    else if (a === 'hsend') {
      if (!sheetOn()) { toast(t('connectFirst')); return; }
      try { const r = await API.manager('rise_sheet_send', { p_week: ui.hoursWeek }); toast(r.ok ? t('weekSent') : t('connectFirst')); } catch (x) { toast(errText(x.code)); }
    }
    else if (a === 'hcsv') downloadCsv(ui.hoursWeek);
    else if (a === 'tadd') teamEditor(null);
    else if (a === 'tedit') teamEditor(b.dataset.p);
    else if (a === 'tpin') newPin(b.dataset.p);
    else if (a === 'treact') {
      const p = person(b.dataset.p); if (!p) return;
      await act('rise_staff_save', { p_id: p.id, p_name: p.name, p_role: p.role, p_tables: p.tables || [], p_active: true }, { ok: t('personSaved'), keep: true });
    }
    else if (a === 'signout') { API.signOut(); location.hash = '#staff'; }
    else if (a === 'mode') {
      if (b.dataset.m === 'request') { ui.open = { type: 'mode' }; confirmBox(t('goLiveT'), t('goLiveP'), 'mode-ok', t('goLive'), 'data-m="request"'); }
      else setMode('preview');
    }
    else if (a === 'mkkiosk') {
      let r; try { r = await API.manager('rise_kiosk', {}); } catch (x) { toast(errText(x.code)); return; }
      API.setKiosk({ token: r.token });
      API.signOut();
      location.hash = '#staff-clock';
      toast(t('tabletDone'));
    }
    else if (a === 'rskiosk') {
      try { await API.manager('rise_kiosk_reset', {}); } catch (x) { toast(errText(x.code)); return; }
      API.setKiosk(null); toast(t('resetTabletsDone')); SET.me = null; render();
    }
    else if (a === 'madd') managerForm();
    else if (a === 'mreset') managerCreate(b.dataset.e, b.dataset.n);
    else if (a === 'mdel') { ui.open = { type: 'mdel' }; confirmBox(t('removeMgrT', { e: esc(b.dataset.e) }), t('removeMgrP'), 'mdel-ok', t('removeMgr'), `data-id="${esc(b.dataset.id)}"`); }
  });
  async function setMode(m) {
    try {
      const r = await API.manager('rise_set_mode', { p_mode: m });
      if (!r.ok) throw new Error();
    } catch (x) { const el = $('#cMsg'); if (el) el.textContent = errText(x.code); else toast(errText(x.code)); return; }
    ui.open = null; R.closeModal(); toast(t('modeSaved')); SET.me = null;
    if (R.reloadAvailability) R.reloadAvailability();
    render();
  }
  $('#staff').addEventListener('submit', e => {
    if (e.target.id === 'loginForm') { e.preventDefault(); login(); }
    else if (e.target.id === 'pwForm') { e.preventDefault(); changePassword(); }
  });
  $('#staff').addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.h-row')) { e.preventDefault(); e.target.click(); }
  });

  const mBody = $('#mBody');
  mBody.addEventListener('click', e => {
    const b = e.target.closest('[data-s]'); if (!b) return;
    const a = b.dataset.s;
    if (a === 'tpl') { $('#eS').value = hm(+b.dataset.a); $('#eE').value = hm(+b.dataset.b); shiftPreview(); }
    else if (a === 'sh-save') shiftSave(b.dataset.p, b.dataset.k);
    else if (a === 'sh-del') act('rise_shift_delete', { p_staff: b.dataset.p, p_day: b.dataset.k }, { ok: t('shiftRemoved'), el: '#eMsg' });
    else if (a === 'rcopy-ok') act('rise_rota_copy', { p_week: ui.rotaWeek }, { ok: t('copied'), el: '#cMsg', errs: { empty: t('copyNone') } });
    else if (a === 'pk') pinKey(b.dataset.n);
    else if (a === 'pdel') { if (pinBusy) return; pinBuf = pinBuf.slice(0, -1); $$('#pinDots i').forEach((d, i) => d.classList.toggle('on', i < pinBuf.length)); $('#pinMsg').textContent = ''; }
    else if (a === 'psave') punchSave();
    else if (a === 'ttab') { const id = b.dataset.t, sel = ui.open && ui.open.sel; if (!sel) return; if (sel.has(id)) sel.delete(id); else sel.add(id); b.setAttribute('aria-pressed', String(sel.has(id))); }
    else if (a === 'tsave') teamSave(true);
    else if (a === 'tleft') teamSave(false);
    else if (a === 'mode-ok') setMode(b.dataset.m);
    else if (a === 'madd-ok') managerCreate($('#mE').value.trim(), $('#mN').value.trim(), '#mMsg');
    else if (a === 'mdel-ok') act('rise_manager_remove', { p_id: b.dataset.id }, { ok: t('mgrRemoved'), el: '#cMsg' }).then(() => { SET.me = null; render(); });
    else if (a === 'mclose') { ui.open = null; R.closeModal(); }
  });
  mBody.addEventListener('input', e => { if (e.target.matches('#eS, #eE, #eW')) shiftPreview(); });
  mBody.addEventListener('change', e => { if (e.target.matches('#eW')) shiftPreview(); });
  document.addEventListener('keydown', e => {
    if ($('#modal').hidden || !ui.open || ui.open.type !== 'pin') return;
    if (/^\d$/.test(e.key)) { e.preventDefault(); pinKey(e.key); }
    else if (e.key === 'Backspace') { e.preventDefault(); mBody.querySelector('[data-s="pdel"]').click(); }
  });

  setInterval(() => { if (ui.tab === 'clock' && location.hash.startsWith('#staff')) tick(); }, 1000);
  setInterval(() => {
    if (location.hash.startsWith('#staff') && $('#modal').hidden && ['rota', 'clock', 'hours', 'team'].includes(ui.tab)) load().then(render);
  }, 60000);

  syncTab();
  window.__staff = { S, weekData, csv, rowFor, today, load };
})();
