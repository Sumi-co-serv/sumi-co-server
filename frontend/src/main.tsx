import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { RecoilRoot } from "recoil";

import moment from "moment";
import "moment/dist/locale/ru";

import "@master/css";

import "./assets/scss/index.scss";
import { PAGES } from "./constants/pages.ts";
import PrivateRoute from "./PrivateRoute";
import NotFoundPage from "./pages/NotFoundPage";
import CTFLevelPage from "./pages/CTFLevelPage";
import CTFPage from "./pages/CTFPage";
// import CTFAdminPage from "./pages/CTFAdminPage";
import CTFLeaderboardPage from "./pages/CTFLeaderboardPage";
import CTFUserStatsPage from "./pages/CTFUserStatsPage";

import { AppLayout } from "./layouts/AppLayout.tsx";
import StudentLoginPage from "./pages/students/auth/StudentLoginPage";
import  {IndexPage} from "./pages/IndexPage.tsx";
import { StudentSingleCoursesPage } from "./pages/students/StudentSingleCoursesPage.tsx";
import { StudentMentorCoursesPage } from "./pages/students/StudentMentorCoursesPage.tsx";
import { StudentSchedulesPage } from "./pages/students/StudentSchedulesPage.tsx";

import { StudentProgressPage } from "./pages/students/StudentProgressPage.tsx";
import { StudentCoursesPage } from "./pages/students/StudentCoursesPage.tsx";
import  ProfilePage  from "./pages/ProfilePage.tsx";
import { StudentCompetitionsPage } from "./pages/students/StudentCompetitionsPage.tsx";
import { StudentCourseLessons } from "./pages/students/StudentCourseLessons.tsx";
import { StudentAuthRegistrationPage } from "./pages/students/auth/StudentAuthRegistrationPage.tsx";
import CTFTrainingPage from "./pages/ctf-v2/CTFTrainingPage";
import CTFChallengePage from "./pages/ctf-v2/CTFChallengePage";
import CTFCombinedLeaderboardPage, { CTFVerifiedProfile } from "./pages/ctf-v2/CTFCombinedLeaderboardPage";
import CTFDoPage from "./pages/CTFDoPage";
import SecretFlag88 from './pages/ctf/SecretFlag88.tsx';
import StudentForgotPasswordPage from "./pages/students/auth/StudentForgotPasswordPage";
// ...




moment.locale("ru");

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <RecoilRoot>
      <BrowserRouter>
        <Routes>
          <Route element={<StudentAuthRegistrationPage />}path={PAGES.AUTH.STUDENT}/>
            <Route path={PAGES.CTF.LEVEL} element={<PrivateRoute><CTFLevelPage /></PrivateRoute>} />
            <Route path={PAGES.CTF.INDEX} element={<PrivateRoute><CTFTrainingPage /></PrivateRoute>} />
            <Route path="/ctf/challenges/:id" element={<PrivateRoute><CTFChallengePage /></PrivateRoute>} />
            <Route path="/ctf/legacy" element={<PrivateRoute><CTFPage /></PrivateRoute>} />
            <Route path={PAGES.CTF.LEADERBOARD} element={<PrivateRoute><CTFCombinedLeaderboardPage /></PrivateRoute>} />
            <Route path="/ctf/v2/user/:uid" element={<PrivateRoute><CTFVerifiedProfile /></PrivateRoute>} />
            <Route path="/ctf/legacy/leaderboard" element={<PrivateRoute><CTFLeaderboardPage /></PrivateRoute>} />
            <Route path={PAGES.CTF.USER_STATS} element={<PrivateRoute><CTFUserStatsPage /></PrivateRoute>} />
            <Route path={PAGES.CTF.DO} element={<PrivateRoute><CTFDoPage /></PrivateRoute>} />
            <Route path="/login" element={<StudentLoginPage />} />
            {/* <Route path={PAGES.CTF.ADMIN} element={<CTFAdminPage />} /> */}
            <Route path={PAGES.CTF.SECRET_FLAG} element={<PrivateRoute><SecretFlag88 /></PrivateRoute>} />
            <Route path="/forgot-password" element={<StudentForgotPasswordPage />} />

            <Route element={<PrivateRoute><AppLayout /></PrivateRoute>}>
            <Route path={PAGES.DASHBOARD.PORTAL} element={<IndexPage />} />
            <Route path={PAGES.DASHBOARD.PROFILE} element={<ProfilePage />} />

            <Route path={PAGES.DASHBOARD.STUDENTS.INDEX}>
              <Route path={PAGES.DASHBOARD.STUDENTS.COURSES}element={<StudentCoursesPage />}/>          
              <Route path={PAGES.DASHBOARD.STUDENTS.COURSE_LESSONS}element={<StudentCourseLessons />}/>             
              <Route path={PAGES.DASHBOARD.STUDENTS.SCHEDULES}element={<StudentSchedulesPage />}/>
              <Route path={PAGES.DASHBOARD.STUDENTS.PROGRESS}element={<StudentProgressPage />}/>             
              <Route path={PAGES.DASHBOARD.STUDENTS.COMPETITIONS}element={<StudentCompetitionsPage />}/>
             </Route>
            <Route path={PAGES.DASHBOARD.COURSES.INDEX}>
              <Route path={PAGES.DASHBOARD.COURSES.MENTOR}element={<StudentMentorCoursesPage />}/>              
              <Route path={PAGES.DASHBOARD.COURSES.SINGLE_COURSES}element={<StudentSingleCoursesPage />}/>             
            </Route>

          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </RecoilRoot>
  </React.StrictMode>,
);
