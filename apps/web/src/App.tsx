import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { BookPage } from "./pages/BookPage";
import { DevWorkbenchPage } from "./pages/DevWorkbenchPage";
import { FeedPage } from "./pages/FeedPage";
import { ProfilePage } from "./pages/ProfilePage";
import { SearchPage } from "./pages/SearchPage";
import { SuggestionsPage } from "./pages/SuggestionsPage";

export function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<FeedPage />} />
        <Route path="/livro/:slug" element={<BookPage />} />
        <Route path="/buscar" element={<SearchPage />} />
        <Route path="/sugestoes" element={<SuggestionsPage />} />
        <Route path="/perfil" element={<ProfilePage />} />
        <Route path="/dev" element={<DevWorkbenchPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}
