import { auth } from "../../firebase";
import { MentorSchedule } from "./mentor-schedule/MentorSchedule";

// Preserve the second existing calendar route using the same schedule data.
export function StudentSchedulesPage() {
  const uid = auth.currentUser?.uid ?? null;
  return <MentorSchedule key={uid ?? "signed-out"} uid={uid} />;
}
