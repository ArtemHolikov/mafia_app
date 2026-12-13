import { Button, CssBaseline, ThemeProvider } from "@mui/material";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import {
  BrowserRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useEffect } from "react";
import { HomePage } from "./pages/HomePage";
import { AcquaintancePage } from "./pages/AcquaintancePage";
import { VotingPage } from "./pages/VotingPage";
import { NightPage } from "./pages/NightPage";
import { DayPage } from "./pages/DayPage";
import { appTheme } from "./theme";

function AppRoutes() {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [location.pathname]);

  return (
    <>
      {location.pathname !== "/" && (
        <Button
          onClick={() => navigate(-1)}
          startIcon={<ArrowBackRoundedIcon />}
          sx={{
            position: "fixed",
            top: "calc(12px + env(safe-area-inset-top))",
            left: { xs: 12, sm: 24 },
            zIndex: 30,
            color: "rgba(248,250,252,0.88)",
            border: "1px solid rgba(255,255,255,0.2)",
            borderRadius: 999,
            background: "rgba(5,13,24,0.76)",
            backdropFilter: "blur(12px)",
            textTransform: "none",
            "&:hover": {
              borderColor: "rgba(255,255,255,0.4)",
              background: "rgba(255,255,255,0.1)",
            },
          }}
        >
          Back
        </Button>
      )}
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/acquaintance" element={<AcquaintancePage />} />
        <Route path="/voting" element={<VotingPage />} />
        <Route path="/night" element={<NightPage />} />
        <Route path="/day" element={<DayPage />} />
      </Routes>
    </>
  );
}

function App() {
  return (
    <ThemeProvider theme={appTheme}>
      <CssBaseline />
      <BrowserRouter basename="/mafia_app">
        <AppRoutes />
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
