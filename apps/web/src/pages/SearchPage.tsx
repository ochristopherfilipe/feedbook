import { Search } from "lucide-react";
import { Link } from "react-router-dom";
import { useFeed } from "../hooks/useContent";

export function SearchPage() {
  const { data } = useFeed();
  const books = data?.books ?? [];

  return (
    <section className="simple-page">
      <h1>Buscar</h1>
      <label className="search-box">
        <Search size={18} />
        <input placeholder="Titulo, autor, tema ou tag" />
      </label>
      <div className="mini-list">
        {books.map((book) => (
          <Link to={`/livro/${book.slug}`} key={book.slug}>
            <img src={book.coverImageUrl} alt={book.title} />
            <span>{book.title}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
