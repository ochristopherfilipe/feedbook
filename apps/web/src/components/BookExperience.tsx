import { ChevronRight, CheckCircle2, Star } from "lucide-react";
import { Link } from "react-router-dom";
import type { FeedBook } from "@feedbook/shared-types";
import { ActionRail } from "./ActionRail";
import { AudioBar } from "./AudioBar";

interface BookExperienceProps {
  book: FeedBook;
  detailed?: boolean;
}

export function BookExperience({ book, detailed = false }: BookExperienceProps) {
  return (
    <article className="book-experience">
      <section className="book-head">
        <img className="book-cover" src={book.coverImageUrl} alt={`Capa de ${book.title}`} />
        <div>
          <p className="eyebrow">{book.genres[0] ?? "Resumo"}</p>
          <h1>{book.title}</h1>
          <p>{book.author}</p>
        </div>
      </section>

      <section className="hero-carousel" aria-label="Carrossel de imagens do livro">
        <img src={book.carousel[0]?.imageUrl ?? book.heroImageUrl} alt={book.carousel[0]?.title ?? book.title} />
        <div className="hero-scrim" />
        <div className="hero-copy">
          <span>{book.carousel[0]?.title ?? "Ideia central"}</span>
          <h2>{book.summary}</h2>
        </div>
        <button className="carousel-next" type="button" aria-label="Proxima imagem">
          <ChevronRight size={28} />
        </button>
      </section>

      {book.audioUrl ? (
        <AudioBar slug={book.slug} durationSeconds={book.audioDurationSeconds} audioUrl={book.audioUrl} />
      ) : null}
      <ActionRail likes={book.likes} comments={book.comments} saves={book.saves} />

      <section className="takeaways-panel">
        <div className="section-title-row">
          <h3>Principais aprendizados</h3>
          <span>
            <Star size={14} fill="currentColor" /> {book.rating}
          </span>
        </div>
        <ul>
          {book.takeaways.slice(0, detailed ? 5 : 3).map((takeaway) => (
            <li key={takeaway}>
              <CheckCircle2 size={19} />
              <p>{takeaway}</p>
            </li>
          ))}
        </ul>
      </section>

      {detailed ? (
        <section className="chapter-list">
          <h3>Resumo por capitulos</h3>
          {book.chapters.map((chapter) => (
            <article className="chapter-item" key={chapter.chapterNumber}>
              <span>{String(chapter.chapterNumber).padStart(2, "0")}</span>
              <div>
                <h4>{chapter.title}</h4>
                <p>{chapter.summary}</p>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <Link className="detail-link" to={`/livro/${book.slug}`}>
          Abrir livro completo
          <ChevronRight size={18} />
        </Link>
      )}
    </article>
  );
}
