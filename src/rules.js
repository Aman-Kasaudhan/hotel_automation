function listFrom(payload, keys) {
  if (Array.isArray(payload)) return payload;
  for (const key of keys) if (Array.isArray(payload?.[key])) return payload[key];
  return [];
}

function roomsFrom(data) {
  return listFrom(data, ["rooms", "items", "results", "data"]);
}

function bookingsFrom(data) {
  return listFrom(data, ["bookings", "items", "results", "data"]);
}

function eventsFrom(data) {
  return listFrom(data, ["events", "items", "results", "data"]);
}

function roomNo(room) {
  return Number(room?.room ?? room?.room_number ?? room?.number ?? room?.id);
}

function floorNo(room) {
  const explicit = Number(room?.floor);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const n = roomNo(room);
  return Number.isFinite(n) ? Math.floor(n / 100) : NaN;
}

function roomType(room) {
  const explicit = String(room?.type ?? room?.room_type ?? "").toLowerCase();
  if (explicit.includes("family")) return 3;
  if (explicit.includes("double")) return 2;
  if (explicit.includes("single")) return 1;

  const last = roomNo(room) % 10;
  if (last === 1 || last === 2) return 1;
  if (last === 3 || last === 4) return 2;
  if (last === 5) return 3;
  return 0;
}

function bookingRoomType(booking){
  const type=String(booking?.room_type??booking?.type??"").toLowerCase();
  if(type.includes("family"))return 3;
  if(type.includes("double"))return 2;
  if(type.includes("single"))return 1;
  const adults=Number(booking?.adults??1);
  const children=Number(booking?.children??0);
  if(children>0||adults>2)return 3;
  if(adults===2)return 2;
  return 1;
}

function isStepFree(booking){
  const comment=String(booking?.comment??"").toLowerCase();
  return booking?.step_free===true||
    booking?.stepFree===true||
    /wheelchair|step.free|mobility access|accessible room/.test(comment);
}

function isOccupied(room) {
  const value = room?.occupied_by ?? room?.occupiedBy ?? room?.occupied;
  return value !== null && value !== undefined && value !== false && value !== "";
}

function isClean(room) {
  return room?.clean === true || room?.is_clean === true || room?.status === "clean";
}

function cleanerInside(room) {
  return room?.cleaner_inside === true || room?.cleanerInside === true;
}

function isFreeAndReady(room) {
  return !isOccupied(room) && isClean(room) && !cleanerInside(room);
}

function bookingId(booking) {
  return String(booking?.booking_id ?? booking?.id ?? "");
}

function bookingRoom(booking) {
  const value = booking?.room ?? booking?.room_number;
  return value === null || value === undefined ? null : Number(value);
}

function eventType(event) {
  return String(event?.type ?? event?.event ?? "");
}

function eventData(event) {
  return event?.data ?? event?.payload ?? event ?? {};
}

function eventId(event){
  return String(event?.seq??event?.event_id??event?.id);
}


function messageTopics(text){
  const t=String(text||"").toLowerCase();
  const topics=[];

if(/breakfast/.test(t))topics.push("breakfast");
if(/noise|loud|party|music|shouting/.test(t))topics.push("noise");
if(/late arrival|arrive late|11pm|flight.*delay/.test(t))topics.push("late_arrival");
if(/early check.?in|before check.?in/.test(t))topics.push("early_checkin");
if(/refund|money back|compensation/.test(t))topics.push("refund");
if(/safe|danger|hurt|injur|fire|smoke|gas|flood|leak|electri/.test(t))topics.push("safety");
if(/broken|not working|doesn't work|does not work|fault|hot water|air.?con/.test(t))topics.push("room_problem");
if(!topics.length)topics.push("question");

  return [...new Set(topics)];
}


function needsEscalation(topics) {
  return topics.includes("safety") || topics.includes("refund");
}

function clearRoomFromText(text) {
  const match = String(text || "").match(/\b(?:room\s*)?(\d{3})\b/i);
  return match ? Number(match[1]) : null;
}

function noticeAction(text) {
  const t = String(text || "").toLowerCase();
  const room = clearRoomFromText(text);
  if (!room) return null;
  if (/\b(clean|cleaning|dirty|housekeep)\b/.test(t)) return { type: "clean", room };
  if (/\b(repair|broken|fix|maintenance)\b/.test(t)) return { type: "repair", room };
  return null;
}

function hotelFinished(status) {
  return status?.finished === true || status?.day_finished === true ||
    status?.complete === true || status?.status === "finished";
}


function nextCursor(eventsResponse,events,current){
  const explicit=eventsResponse?.next??
    eventsResponse?.next_after??
    eventsResponse?.next_cursor;

  if(explicit!==undefined&&explicit!==null)return explicit;

  const seqs=events.map(e=>Number(e.seq)).filter(Number.isFinite);

  return seqs.length
    ?Math.max(Number(current)||0,...seqs)
    :current;
}


function hotelMinutes(time){
  if(!time)return null;
  const match=String(time).match(/^(\d{1,2}):(\d{2})$/);
  if(!match)return null;
  return Number(match[1])*60+Number(match[2]);
}

function isArrivalDue(booking,hotelTime){
  const arrival=hotelMinutes(booking?.arrival_time);
  const now=hotelMinutes(hotelTime);
  return arrival!==null&&now!==null&&arrival<=now;
}


module.exports = {
  listFrom, roomsFrom, bookingsFrom, eventsFrom, roomNo, floorNo, roomType,
  bookingRoomType, isStepFree, isOccupied, isClean, cleanerInside,hotelMinutes,isArrivalDue,
  isFreeAndReady, bookingId, bookingRoom, eventType, eventData, eventId,
  messageTopics, needsEscalation, noticeAction, hotelFinished, nextCursor
};
