import React, { lazy, Suspense, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  motion,
} from "framer-motion";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/outfit/wght.css";
import "@fontsource/barlow-condensed/latin-800.css";
import "@fontsource/barlow-condensed/latin-ext-800.css";
import "./style.css";
import "./pages.css";
import { LibraryProvider, useLibrary } from "./library";
import Nav, { Brand } from "./components/Nav";
import { Browse, Home, Empty } from "./pages/Browse";
const Detail = lazy(() => import("./pages/Detail"));
const Studio = lazy(() => import("./pages/Studio"));
function App() {
  const loc = useLocation(),
    { loading, error, reload } = useLibrary();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    const names = {
      "/": "Inicio",
      "/catalogo": "Catálogo",
      "/lista": "Mi lista",
      "/admin": "ZenStudio",
      "/continuar": "Continuar viendo",
      "/recientes": "Recién subidos",
    };
    if (names[loc.pathname])
      document.title = names[loc.pathname] + " · ZenAnime";
  }, [loc.pathname]);
  return (
    <MotionConfig reducedMotion="user">
      <Nav />
      {loading ? (
        <main
          className="frame skeleton-page"
          aria-label="Cargando catálogo"
          aria-busy="true"
        >
          <div className="skeleton big" />
          <div className="skeleton" />
        </main>
      ) : error ? (
        <main className="subpage frame">
          <Empty title="Biblioteca sin conexión">
            <p>{error}</p>
            <button className="btn primary" onClick={reload}>
              Reintentar
            </button>
          </Empty>
        </main>
      ) : (
        <LayoutGroup>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.div
              className="route"
              key={loc.pathname}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
            >
              <Routes location={loc}>
                <Route path="/" element={<Home />} />
                {["catalogo", "lista", "recientes", "continuar"].map((mode) => (
                  <Route
                    key={mode}
                    path={"/" + mode}
                    element={<Browse mode={mode} />}
                  />
                ))}
                <Route path="/anime/:id" element={<Detail />} />
                <Route path="/admin" element={<Studio />} />
                <Route
                  path="*"
                  element={
                    <main className="frame subpage">
                      <Empty title="Página no encontrada">
                        <Link to="/" className="btn primary">
                          Volver al inicio
                        </Link>
                      </Empty>
                    </main>
                  }
                />
              </Routes>
            </motion.div>
          </AnimatePresence>
        </LayoutGroup>
      )}
      <footer className="frame">
        <Link to="/" aria-label="ZenAnime, volver al inicio">
          <Brand />
        </Link>
        <nav>
          <Link to="/catalogo">Catálogo</Link>
          <Link to="/lista">Mi lista</Link>
          <Link to="/admin">ZenStudio</Link>
        </nav>
      </footer>
    </MotionConfig>
  );
}
const root = import.meta.hot?.data.root ?? createRoot(document.getElementById("root"));
if (import.meta.hot) import.meta.hot.data.root = root;
root.render(
  <BrowserRouter>
    <LibraryProvider>
      <Suspense
        fallback={
          <main
            className="frame skeleton-page"
            aria-label="Cargando vista"
            aria-busy="true"
          >
            <div className="skeleton big" />
          </main>
        }
      >
        <App />
      </Suspense>
    </LibraryProvider>
  </BrowserRouter>,
);
