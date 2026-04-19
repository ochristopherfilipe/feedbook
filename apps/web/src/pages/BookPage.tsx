import { Link, useParams } from "react-router-dom";
import { BookExperience } from "../components/BookExperience";
import { useBook } from "../hooks/useContent";

export function BookPage() {
  const { slug } = useParams();
  const { data: book, isLoading } = useBook(slug);

  if (isLoading) return <div className="empty-state">Abrindo livro...</div>;

  if (!book) {
    return (
      <section className="empty-state">
        <h1>Livro nao encontrado.</h1>
        <Link className="primary-link" to="/">
          Voltar ao feed
        </Link>
      </section>
    );
  }

  return <BookExperience book={book} detailed />;
}
