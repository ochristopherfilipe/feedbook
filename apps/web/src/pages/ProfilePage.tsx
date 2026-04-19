import { Bookmark, Heart, History } from "lucide-react";

export function ProfilePage() {
  return (
    <section className="simple-page">
      <h1>Perfil</h1>
      <div className="profile-card">
        <div className="profile-avatar">JS</div>
        <div>
          <h2>Joel Santos</h2>
          <p>Preferencia atual: resumos curtos com audio.</p>
        </div>
      </div>
      <div className="profile-stats">
        <span>
          <Heart size={18} /> Curtidos
        </span>
        <span>
          <Bookmark size={18} /> Salvos
        </span>
        <span>
          <History size={18} /> Historico
        </span>
      </div>
    </section>
  );
}
