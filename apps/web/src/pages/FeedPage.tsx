import { Link } from "react-router-dom";
import { BookExperience } from "../components/BookExperience";
import { useFeed } from "../hooks/useContent";

export function FeedPage() {
  const { data, isLoading } = useFeed();
  const books = data?.books ?? [];

  if (isLoading) {
    return <div className="empty-state">Carregando feed...</div>;
  }

  if (books.length === 0) {
    return (
      <section className="empty-state">
        <h1>Nenhum livro publicado ainda.</h1>
        <p>Os pacotes gerados ficam em revisao antes de entrar no feed.</p>
        <Link className="primary-link" to="/dev">
          Abrir bancada dev
        </Link>
      </section>
    );
  }

  return (
    <div className="feed-stack">
      {books.map((book) => (
        <BookExperience key={book.slug} book={book} />
      ))}
    </div>
  );
}
