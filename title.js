/* Reviews scroller on the home page. */
{
    const track = document.getElementById("testimonials");
    if (track) {
        const items = [...track.children];
        let i = 0, timer;
        const go = n => {
            i = (n + items.length) % items.length;
            track.scrollTo({ left: items[i].offsetLeft - track.offsetLeft, behavior: "smooth" });
        };
        const restart = () => {
            clearInterval(timer);
            if (!matchMedia("(prefers-reduced-motion: reduce)").matches) timer = setInterval(() => go(i + 1), 7000);
        };
        document.querySelector(".t-nav .prev").addEventListener("click", () => { go(i - 1); restart(); });
        document.querySelector(".t-nav .next").addEventListener("click", () => { go(i + 1); restart(); });
        track.addEventListener("scroll", () => {
            const w = track.clientWidth || 1;
            i = Math.round(track.scrollLeft / w);
        }, { passive: true });
        track.addEventListener("keydown", e => {
            if (e.key === "ArrowRight") go(i + 1);
            if (e.key === "ArrowLeft") go(i - 1);
        });
        track.tabIndex = 0;
        restart();
    }
}
