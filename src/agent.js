const { getJson, postJson } = require("./api");
const R = require("./rules");
const { remember, saveState } = require("./state");

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

class HotelAgent {
  constructor(api, state, stateFile, dryRun) {
    this.api = api;
    this.state = state;
    this.stateFile = stateFile;
    this.dryRun = dryRun;
    this.lastRooms = [];
    this.lastBookings = [];
  }

  persist() { saveState(this.stateFile, this.state); }

  async fetchSnapshot() {
    const [status, roomsData, bookingsData] = await Promise.all([
      getJson(this.api, "/status"),
      getJson(this.api, "/rooms"),
      getJson(this.api, "/bookings")
    ]);
    this.lastRooms = R.roomsFrom(roomsData);
    this.lastBookings = R.bookingsFrom(bookingsData);
    return { status, roomsData, bookingsData };
  }


chooseRoom(booking){
  const requiredType=R.bookingRoomType(booking);

  const candidates=this.lastRooms.filter(room=>{
    if(!R.isFreeAndReady(room))return false;
    if(R.roomType(room)<requiredType)return false;
    if(R.isStepFree(booking)&&R.floorNo(room)!==1)return false;
    return true;
  });

  candidates.sort((a,b)=>
    R.roomType(a)-R.roomType(b)||
    R.roomNo(a)-R.roomNo(b)
  );

  return candidates[0]||null;
}

  
async assignArrivingBooking(booking){
  const id=R.bookingId(booking);
  if(!id)return;

  const status=String(booking.status||"").toLowerCase();

  if(status!=="expected")return;
  if(R.bookingRoom(booking)!==null)return;

  const room=this.chooseRoom(booking);

  if(!room){
    console.log("No suitable room available:",id);
    return;
  }

  const roomNumber=R.roomNo(room);

  console.log(`Assigning booking ${id} to room ${roomNumber}`);

  try{
    const result=await postJson(this.api,"/assign",{
      booking_id:id,
      room:roomNumber
    },this.dryRun);

    console.log("Assignment response:",result);
  }catch(error){
    console.error("Assignment failed:",error.response?.data||error.message);
  }
}
async processArrivals(hotelTime){
  for(const booking of this.lastBookings){
    if(booking.status!=="expected")continue;
    if(R.bookingRoom(booking))continue;
    if(!R.isArrivalDue(booking,hotelTime))continue;

    await this.assignArrivingBooking(booking);
  }
}


  async startCleaning(roomNumber) {
    const room = this.lastRooms.find(r => R.roomNo(r) === Number(roomNumber));
    if (!room) {
      console.warn(`Cannot clean room ${roomNumber}: room not found in current room snapshot.`);
      return;
    }
    if (R.isOccupied(room) || R.cleanerInside(room)) {
      console.warn(`Skipping cleaning room ${roomNumber}: occupied or cleaner already inside.`);
      return;
    }
    if (this.state.activeCleanings.length >= 2) {
      console.log(`Cleaning queue: room ${roomNumber} waits; both cleaners are assigned.`);
      return;
    }
    if (this.state.activeCleanings.includes(String(roomNumber))) return;

    await postJson(this.api, "/clean", { room: Number(roomNumber) }, this.dryRun);
    if (!this.dryRun) remember(this.state.activeCleanings, roomNumber);
    remember(this.state.cleanedRooms, roomNumber);
    this.persist();
  }

  async startRepair(roomNumber) {
    if (this.state.activeRepairs.length >= 1) {
      console.log(`Repair queue: room ${roomNumber} waits; repair person is assigned.`);
      return;
    }
    if (this.state.activeRepairs.includes(String(roomNumber))) return;
    await postJson(this.api, "/repair", { room: Number(roomNumber) }, this.dryRun);
    if (!this.dryRun) remember(this.state.activeRepairs, roomNumber);
    remember(this.state.repairRooms, roomNumber);
    this.persist();
  }

 
async processMessage(event){
  const data=R.eventData(event);
  const messageId=String(data.message_id??data.id??"");
  const text=String(data.text??data.message??"");

  if(!messageId||!text||this.state.repliedMessages.includes(messageId))return;

  const topics=R.messageTopics(text);
  const booking=this.lastBookings.find(
    b=>R.bookingId(b)===String(data.booking_id??"")
  );
  const room=booking?R.bookingRoom(booking):null;

  if(topics.includes("room_problem")&&room){
    await this.startRepair(room);
  }

  const replies=[];

  if(topics.includes("safety")){
    replies.push("Thank you for alerting us. We are treating this as urgent and have notified the responsible team.");
  }

  if(topics.includes("room_problem")){
    replies.push("We are sorry about this issue. We have logged it and requested maintenance assistance.");
  }

  if(topics.includes("breakfast")){
    replies.push("Thank you for asking. Our reception team will confirm the breakfast finishing time.");
  }

  if(topics.includes("noise")){
    replies.push("Thank you for informing us. We will contact the appropriate team to investigate the noise.");
  }

  if(topics.includes("refund")){
    replies.push("Your refund request has been forwarded to the manager for review. We will update you after a decision.");
  }

  if(topics.includes("late_arrival")){
    replies.push("Thank you for informing us. We have recorded your expected arrival time and will check the arrangements.");
  }

  if(topics.includes("early_checkin")){
    replies.push("Thank you for your request. Early check-in depends on room availability. Reception will confirm.");
  }

  if(topics.includes("lost_property")){
    replies.push("We have received your lost-property report. Our team will investigate and update you.");
  }

  if(replies.length===0){
    replies.push("Thank you for your message. Our team will get back to you shortly.");
  }

  const escalate=topics.includes("safety")||topics.includes("refund");

  await postJson(this.api,"/reply",{
    message_id:messageId,
    text:replies.join(" "),
    topics,
    escalate
  },this.dryRun);

  remember(this.state.repliedMessages,messageId);
  this.persist();
}


  async processNotice(event) {
    const data = R.eventData(event);
    const id = R.eventId(event);
    if (this.state.handledNotices.includes(id)) return;
    const text = String(data.text ?? data.notice ?? "");
    const action = R.noticeAction(text);

    if (!action) {
      console.warn("Notice needs human interpretation before its deadline:", text);
      remember(this.state.handledNotices, id);
      this.persist();
      return;
    }

    if (action.type === "clean") await this.startCleaning(action.room);
    if (action.type === "repair") await this.startRepair(action.room);

    remember(this.state.handledNotices, id);
    this.persist();
  }

  async processEvents(events) {
    for (const event of events) {
      const id = R.eventId(event);
      if (this.state.seenEvents.includes(id)) continue;

      const type = R.eventType(event);
      const data = R.eventData(event);

      try {
        if (type === "guest.checked_out") {
          const room = Number(data.room);
          if (room) await this.startCleaning(room);
        } else if (type === "message.received") {
          await this.processMessage(event);
        } else if (type === "notice") {
          await this.processNotice(event);
        } else if (type === "guest.arrived") {
          const booking = this.lastBookings.find(b => R.bookingId(b) === String(data.booking_id));
          if (booking) await this.assignArrivingBooking(booking);
        } else if (type === "cleaning.finished") {
          this.state.activeCleanings = this.state.activeCleanings.filter(x => x !== String(data.room));
          this.persist();
        } else if (type === "repair.finished") {
          this.state.activeRepairs = this.state.activeRepairs.filter(x => x !== String(data.room));
          this.persist();
        }

else if(type==="booking.created"){
  const booking={
    ...data,
    booking_id:data.booking_id,
    status:data.status||"expected"
  };

  const index=this.lastBookings.findIndex(
    b=>R.bookingId(b)===String(booking.booking_id)
  );

  if(index>=0)this.lastBookings[index]=booking;
  else this.lastBookings.push(booking);

  console.log("New booking detected:",booking.booking_id);
}
else if(type==="booking.changed"){
  const index=this.lastBookings.findIndex(
    b=>R.bookingId(b)===String(data.booking_id)
  );

  if(index>=0){
    this.lastBookings[index]={
      ...this.lastBookings[index],
      ...data
    };
  }
  console.log("Booking updated:",data.booking_id);
}

      } catch (error) {
        console.error(`Could not process event ${type}:`, error.response?.data || error.message);
        // Do not mark failed events as seen; they can be retried next poll.
        continue;
      }

      remember(this.state.seenEvents, id);
      this.persist();
    }
  }

  async tick() {
    const snapshot = await this.fetchSnapshot();
    const eventResponse = await getJson(this.api, `/events?after=${encodeURIComponent(this.state.after)}`);
    const events = R.eventsFrom(eventResponse);
console.log("EVENT RESPONSE:",JSON.stringify(eventResponse,null,2));
    await this.processEvents(events);
   await this.processArrivals(snapshot.status?.hotel_time);

    this.state.after = R.nextCursor(eventResponse, events, this.state.after);
    this.persist();

    console.log(
 
     `Hotel time: ${snapshot.status?.hotel_time ?? "unknown"} | ` +
      `rooms=${this.lastRooms.length} bookings=${this.lastBookings.length} events=${events.length}`
    );
    return snapshot.status;
  }

async run(intervalMs){
  console.log(`Starting hotel agent. DRY_RUN=${this.dryRun}`);

  while(true){
    try{
      const status=await this.tick();

      if(R.hotelFinished(status)){
        console.log("Hotel day finished. Stopping agent.");
        break;
      }
    }catch(error){
      const message=error.response?.data?.error||error.message;

      if(message==="The hotel day is over."||
         message==="No hotel day is running. Start one on your interview page."){
        console.log("Hotel session ended. Stopping agent.");
        break;
      }

      console.error("Polling failed:",message);
    }

    await sleep(intervalMs);
  }
}

}

module.exports = { HotelAgent };
