import { auth } from "../../firebase";
import { MentorSchedule } from "./mentor-schedule/MentorSchedule";

// The portal's “График менторов → Запись” card already points to this route.
export function StudentSingleCoursesPage() {
  const uid = auth.currentUser?.uid ?? null;
  return <MentorSchedule key={uid ?? "signed-out"} uid={uid} />;
}
