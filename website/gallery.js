const search = document.querySelector("#search");
const cards = [...document.querySelectorAll("[data-search]")];
if (search) {
  search.addEventListener("input", () => {
    const query = search.value.trim().toLocaleLowerCase();
    let count = 0;
    for (const card of cards) {
      card.hidden = !card.dataset.search.includes(query);
      if (!card.hidden) count++;
    }
    document.querySelector("#result-count").textContent = `${count} 个扩展`;
    const empty = document.querySelector("#no-results");
    if (empty) empty.hidden = count !== 0;
  });
}
