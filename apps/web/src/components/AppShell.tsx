import { BookOpen, Menu, Search, UserRound } from "lucide-react";
import { Link, NavLink, useLocation } from "react-router-dom";
import type { PropsWithChildren } from "react";

const navItems = [
  { to: "/", label: "Inicio", icon: BookOpen },
  { to: "/buscar", label: "Buscar", icon: Search },
  { to: "/sugestoes", label: "Sugerir", icon: Menu },
  { to: "/perfil", label: "Perfil", icon: UserRound }
];

export function AppShell({ children }: PropsWithChildren) {
  const location = useLocation();
  const isDev = location.pathname.startsWith("/dev");

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="icon-button" type="button" aria-label="Menu">
          <Menu size={22} strokeWidth={1.7} />
        </button>
        <Link className="brand" to="/">
          {isDev ? "Bancada Dev" : "Feedbook"}
        </Link>
        <Link className="avatar-button" to="/perfil" aria-label="Abrir perfil">
          <span>JS</span>
        </Link>
      </header>

      <main className="main-content">{children}</main>

      {!isDev ? (
        <nav className="bottom-nav" aria-label="Navegacao principal">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink key={item.to} className="bottom-nav-item" to={item.to}>
                <Icon size={21} strokeWidth={1.7} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      ) : null}
    </div>
  );
}
