export function SuggestionsPage() {
  return (
    <section className="simple-page">
      <h1>Sugerir livro</h1>
      <form className="suggestion-form">
        <label>
          Titulo
          <input placeholder="Ex: O Poder do Habito" />
        </label>
        <label>
          Autor
          <input placeholder="Autor ou autora" />
        </label>
        <label>
          Por que esse livro?
          <textarea placeholder="Conte o motivo da sugestao" rows={5} />
        </label>
        <button type="button">Enviar sugestao</button>
      </form>
    </section>
  );
}
