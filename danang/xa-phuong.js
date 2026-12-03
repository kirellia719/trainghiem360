/* =========================================================
   XA-PHUONG.JS

   Trang hồ sơ chi tiết xã, phường:
   - Đọc dữ liệu từ /danang/xa-phuong.json
   - Hiển thị giới thiệu, chỉ số, thư viện ảnh
   - Tô sáng đơn vị trên bản đồ SVG
   - Sinh liên kết tới các đơn vị lân cận từ dữ liệu tiếp giáp
   ========================================================= */

(() => {
    "use strict";

    const DATA_URL = "/danang/xa-phuong.json";
    const MAP_PAGE = "/danang";
    const PAGE_URL = "/danang/xa-phuong.html";
    const COORDS_URL = "/danang/toa-do.json";
    const STREETVIEW_URL = "/danang/toa-do-360.json";

    // API key của Maps Embed API (miễn phí, không giới hạn lượt gọi).
    // Dán key vào đây và giới hạn key theo tên miền của website.
    // Bỏ trống thì dùng khung nhúng Street View công khai của Google Maps.
    const STREETVIEW_KEY = "";
    const STREETVIEW_FOV = 90;

    const MODE_BUTTON_ACTIVE = "rounded-full px-4 py-1.5 text-sm font-bold transition bg-vietnam-red text-white";
    const MODE_BUTTON_IDLE = "rounded-full px-4 py-1.5 text-sm font-bold transition text-vietnam-muted hover:text-vietnam-red";

    const $ = (id) => document.getElementById(id);

    const numberFormat = new Intl.NumberFormat("vi-VN");
    const areaFormat = new Intl.NumberFormat("vi-VN", {
        maximumFractionDigits: 2
    });

    let units = [];
    let coordsPromise = null;
    let streetViewPromise = null;

    // =====================================================
    // TIỆN ÍCH
    // =====================================================

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, (character) => {
            const entities = {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            };

            return entities[character];
        });
    }

    function escapeRegExp(value) {
        return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }

    function typeIcon(type) {
        if (type === "Xã") return "fa-tractor";
        if (type === "Đặc khu") return "fa-water";
        return "fa-city";
    }

    function unitType(name) {
        const type = String(name).split(" ")[0];
        return type === "Đặc" ? "Đặc khu" : type;
    }

    function unitLink(id) {
        return `${PAGE_URL}?id=${encodeURIComponent(id)}`;
    }

    function provinceList() {
        return typeof PROVINCES === "object" && PROVINCES
            ? Object.values(PROVINCES)
            : [];
    }

    // =====================================================
    // KHỞI ĐỘNG
    // =====================================================

    async function init() {
        const params = new URLSearchParams(window.location.search);
        const key = (params.get("slug") || params.get("id") || "").trim();

        try {
            const response = await fetch(DATA_URL);

            if (!response.ok) throw new Error(`HTTP ${response.status}`);

            units = await response.json();
        } catch (error) {
            showError("Không tải được dữ liệu hồ sơ. Vui lòng kiểm tra kết nối và thử lại.");
            return;
        }

        if (!key) {
            showError("Đường dẫn thiếu thông tin địa phương. Hãy chọn một đơn vị trên bản đồ Đà Nẵng.");
            return;
        }

        const unit = /^\d+$/.test(key)
            ? units.find((item) => item.id === Number(key))
            : units.find((item) => item.slug === key.toLowerCase());

        if (unit) {
            renderUnit(unit);
            return;
        }

        const province = provinceList().find((item) => String(item.id) === String(key));

        if (province) {
            renderFallback(province);
            return;
        }

        showError("Không tìm thấy hồ sơ cho địa phương này.");
    }

    // =====================================================
    // TRẠNG THÁI
    // =====================================================

    function showPage() {
        $("loadingState").classList.add("hidden");
        $("errorState").classList.add("hidden");
        $("pageContent").classList.remove("hidden");
    }

    function showError(message) {
        $("loadingState").classList.add("hidden");
        $("pageContent").classList.add("hidden");
        $("errorMessage").textContent = message;
        $("errorState").classList.remove("hidden");
    }

    // =====================================================
    // RENDER HỒ SƠ ĐẦY ĐỦ
    // =====================================================

    function renderUnit(unit) {
        document.title = `${unit.name} - Đà Nẵng`;

        const description = $("pageDescription");
        if (description) {
            description.setAttribute("content", unit.introduction.slice(0, 160));
        }

        $("crumbType").textContent = "Hồ sơ địa phương";
        $("unitName").textContent = unit.name;

        $("mapLink").href = `${MAP_PAGE}?xa=${encodeURIComponent(unit.mapId)}`;

        renderIntro(unit);
        renderGallery(unit.gallery);
        renderInfo(unit);
        renderLocationLine(unit.mapId);
        renderDirections(unit.geography);
        renderNeighbors(unit);
        renderPager(unit);

        setupMiniMap(unit.mapId);
        setupLocationModes(unit.mapId);

        setupLightbox(unit.gallery);

        setupShare(unit.name);

        showPage();
        renderUnitShape(unit.mapId);
    }

    function renderInfo(unit) {
        const hasPopulation = typeof unit.population === "number";
        const hasDensity = typeof unit.density === "number";

        $("infoArea").textContent = `${areaFormat.format(unit.areaKm2)} km²`;
        $("infoPopulation").textContent = hasPopulation
            ? `${numberFormat.format(unit.population)} người`
            : "Đặc thù";
        $("infoDensity").textContent = hasDensity
            ? `${numberFormat.format(unit.density)} người/km²`
            : "Không tính";

        const adminFact = unit.facts.find((fact) => fact.label.startsWith("Đặc điểm"));
        $("infoAdmin").textContent = adminFact ? adminFact.value : "";

    }

    function renderIntro(unit) {
        $("introText").innerHTML = `<p>${escapeHTML(unit.introduction)}</p>`;
        $("mergedBlock").classList.add("hidden");
    }

    function renderGallery(gallery) {
        const section = $("gallerySection");
        const grid = $("galleryGrid");

        if (!gallery.length) {
            section.classList.add("hidden");
            return;
        }

        grid.innerHTML = gallery
            .map((image, index) => `
                <figure class="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
                    <button type="button" data-gallery-index="${index}"
                        class="block w-full cursor-zoom-in overflow-hidden bg-stone-100"
                        aria-label="Xem lớn: ${escapeHTML(image.caption || image.label)}">
                        <img src="${escapeHTML(image.src)}" alt="${escapeHTML(image.alt || image.caption)}"
                            width="1200" height="800" loading="lazy"
                            class="aspect-[16/10] w-full object-cover transition duration-300 hover:scale-[1.03]">
                    </button>

                    <figcaption class="px-4 py-4">
                        <p class="text-xs font-bold uppercase tracking-wider text-vietnam-red">
                            ${escapeHTML(image.label)}
                        </p>
                        <p class="mt-1 text-sm leading-6 text-vietnam-ink/80">${escapeHTML(image.caption)}</p>
                    </figcaption>
                </figure>
            `)
            .join("");

        section.classList.remove("hidden");
    }

    function renderUnitShape(mapId) {
        const holder = $("unitShape");
        const block = $("unitShapeBlock");
        const object = $("miniMap");

        if (!holder || !block || !object) return;

        let attempts = 0;

        const paint = () => {
            const svgDocument = object.contentDocument;
            const source = svgDocument && svgDocument.getElementById(String(mapId));

            if (!source) return false;

            const svgNS = "http://www.w3.org/2000/svg";

            // Đo hình dạng trong một SVG tạm để không phụ thuộc trạng thái hiển thị.
            const measurer = document.createElementNS(svgNS, "svg");
            measurer.setAttribute("style", "position:absolute;left:-9999px;top:0;width:0;height:0;overflow:hidden");

            const probe = source.cloneNode(true);
            probe.setAttribute("fill", "currentColor");
            probe.setAttribute("stroke", "none");
            measurer.appendChild(probe);
            document.body.appendChild(measurer);

            let box = null;
            try {
                box = probe.getBBox();
            } catch (error) {
                box = null;
            }

            measurer.remove();

            if (!box || box.width <= 0 || box.height <= 0) {
                if (attempts++ < 12) window.requestAnimationFrame(paint);
                return true;
            }

            const shape = document.createElementNS(svgNS, "svg");
            shape.setAttribute("class", "h-full w-full");
            shape.setAttribute("aria-hidden", "true");

            const path = source.cloneNode(true);
            path.setAttribute("fill", "currentColor");
            path.setAttribute("stroke", "none");

            const padding = Math.max(box.width, box.height) * 0.06 + 4;

            shape.setAttribute(
                "viewBox",
                `${box.x - padding} ${box.y - padding} ${box.width + padding * 2} ${box.height + padding * 2}`
            );

            shape.appendChild(path);
            holder.replaceChildren(shape);
            block.classList.remove("hidden");

            return true;
        };

        if (!paint()) {
            object.addEventListener("load", () => paint(), { once: true });
        }
    }

    function renderMergedChips(items) {
        const block = $("mergedBlock");
        const container = $("mergedChips");

        if (!items.length) {
            block.classList.add("hidden");
            return;
        }

        container.innerHTML = items
            .map((item) => `
                <span class="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-sm text-vietnam-muted">
                    <i class="fa-solid fa-location-crosshairs text-[11px] text-vietnam-red/70" aria-hidden="true"></i>
                    ${escapeHTML(item)}
                </span>
            `)
            .join("");

        block.classList.remove("hidden");
    }

    function renderDirections(geography) {
        const container = $("directionList");

        container.innerHTML = geography
            .map((row) => `
                <div class="flex gap-3 py-3 first:pt-3">
                    <span class="min-w-[74px] text-base font-bold text-vietnam-ink">${escapeHTML(row.label)}</span>
                    <span class="text-base leading-7 text-vietnam-muted">${escapeHTML(row.value)}</span>
                </div>
            `)
            .join("");
    }

    // =====================================================
    // ĐƠN VỊ LÂN CẬN
    // =====================================================

    function findNeighbors(unit) {
        const sorted = provinceList().slice().sort((a, b) => b.name.length - a.name.length);
        const found = new Map();

        unit.geography.forEach((row) => {
            let work = row.value || "";

            sorted.forEach((province) => {
                if (province.id === unit.id) return;

                const shortName = province.name.replace(/^(Phường|Xã|Đặc khu|Thị trấn)\s+/u, "");
                const pattern = new RegExp(
                    `(?:Phường|Xã|Đặc khu|Thị trấn)\\s+${escapeRegExp(shortName)}`,
                    "iu"
                );
                const match = pattern.exec(work);

                if (!match) return;

                found.set(province.id, province);
                work = work.slice(0, match.index) +
                    " ".repeat(match[0].length) +
                    work.slice(match.index + match[0].length);
            });
        });

        return [...found.values()];
    }

    function renderNeighbors(unit) {
        const neighbors = findNeighbors(unit);
        const block = $("neighborBlock");

        if (!neighbors.length) {
            block.classList.add("hidden");
            return;
        }

        $("neighborChips").innerHTML = neighbors
            .map((province) => `
                <a href="${unitLink(province.id)}"
                    class="inline-flex items-center gap-2 rounded-full border border-vietnam-red/15 bg-vietnam-light px-3 py-1.5 text-sm font-semibold text-vietnam-red transition hover:bg-vietnam-red hover:text-white">
                    <i class="fa-solid ${typeIcon(unitType(province.name))} text-[11px]" aria-hidden="true"></i>
                    ${escapeHTML(province.name)}
                </a>
            `)
            .join("");

        block.classList.remove("hidden");
    }

    // =====================================================
    // ĐIỀU HƯỚNG TRƯỚC / SAU
    // =====================================================

    function renderPager(unit) {
        const all = provinceList().sort((a, b) => a.id - b.id);
        const index = all.findIndex((province) => province.id === unit.mapId);

        const previous = index > 0 ? all[index - 1] : null;
        const next = index !== -1 && index < all.length - 1 ? all[index + 1] : null;

        setPagerLink("prevLink", "prevName", previous);
        setPagerLink("nextLink", "nextName", next);

        $("nextLink").classList.toggle("sm:col-start-2", !previous && Boolean(next));
    }

    function setPagerLink(linkId, nameId, province) {
        const link = $(linkId);

        if (!province) {
            link.classList.add("hidden");
            link.removeAttribute("href");
            return;
        }

        link.classList.remove("hidden");
        link.href = unitLink(province.id);
        $(nameId).textContent = province.name;
    }

    // =====================================================
    // HỒ SƠ CHƯA CẬP NHẬT
    // =====================================================

    function renderFallback(province) {
        document.title = `${province.name} - Đà Nẵng`;
        $("crumbType").textContent = "Hồ sơ địa phương";
        $("unitName").textContent = province.name;
        $("mapLink").href = `${MAP_PAGE}?xa=${encodeURIComponent(province.id)}`;

        $("unitShapeBlock").classList.add("hidden");
        $("heroGrid").style.gridTemplateColumns = "1fr";
        $("gallerySection").classList.add("hidden");
        $("infoSection").classList.add("hidden");
        $("noticeSection").classList.remove("hidden");

        $("introText").textContent = province.intro || "Chưa có thông tin giới thiệu.";

        const merged = String(province.other || "")
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean);

        renderMergedChips(merged);

        $("directionTitle").textContent = "Thông tin tóm tắt";

        const rows = [
            { label: "Lịch sử", value: province.history },
            { label: "Sản xuất", value: province.production },
            { label: "Phong tục, văn hóa", value: province.customs },
            { label: "Đời sống", value: province.lifestyle }
        ].filter((row) => row.value);

        $("directionList").innerHTML = rows.length
            ? rows
                .map((row) => `
                    <div class="flex flex-col gap-1 py-3">
                        <span class="text-xs font-bold uppercase tracking-wider text-vietnam-muted">
                            ${escapeHTML(row.label)}
                        </span>
                        <span class="text-sm leading-6 text-vietnam-ink/80">${escapeHTML(row.value)}</span>
                    </div>
                `)
                .join("")
            : `<p class="py-3 text-sm text-vietnam-muted">Chưa có thông tin.</p>`;

        $("neighborBlock").classList.add("hidden");

        renderPager({ mapId: province.id });
        setupMiniMap(province.id);
        setupLocationModes(province.id);
        renderLocationLine(province.id);
        setupShare(province.name);

        showPage();
    }

    // =====================================================
    // BẢN ĐỒ NHỎ
    // =====================================================

    function distanceKm(from, to) {
        const earthRadius = 6371;
        const rad = Math.PI / 180;
        const deltaLat = (to.lat - from.lat) * rad;
        const deltaLng = (to.lng - from.lng) * rad;
        const h = Math.sin(deltaLat / 2) ** 2 +
            Math.cos(from.lat * rad) * Math.cos(to.lat * rad) * Math.sin(deltaLng / 2) ** 2;

        return 2 * earthRadius * Math.asin(Math.sqrt(h));
    }

    function bearingDegrees(from, to) {
        const rad = Math.PI / 180;
        const y = Math.sin((to.lng - from.lng) * rad) * Math.cos(to.lat * rad);
        const x = Math.cos(from.lat * rad) * Math.sin(to.lat * rad) -
            Math.sin(from.lat * rad) * Math.cos(to.lat * rad) * Math.cos((to.lng - from.lng) * rad);

        return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
    }

    function compassWord(degrees) {
        const directions = ["bắc", "đông bắc", "đông", "đông nam", "nam", "tây nam", "tây", "tây bắc"];
        return directions[Math.round(degrees / 45) % 8];
    }

    async function renderLocationLine(mapId) {
        const line = $("locationLine");
        const text = $("locationLineText");

        if (!line || !text) return;

        const coords = await loadCoords();
        const point = coords[String(mapId)];
        const center = coords["1"];

        if (!point || !center) return;

        if (String(mapId) === "1") {
            text.textContent = "Trung tâm thành phố Đà Nẵng";
        } else {
            const km = distanceKm(center, point);
            const distance = km < 1
                ? "dưới 1 km"
                : km < 10
                    ? `${km.toFixed(1).replace(".", ",")} km`
                    : `${Math.round(km)} km`;

            text.textContent =
                `Cách trung tâm ${distance} về phía ${compassWord(bearingDegrees(center, point))}`;
        }

        line.classList.remove("hidden");
        line.classList.add("flex");
    }

    function loadCoords() {
        if (!coordsPromise) {
            coordsPromise = fetch(COORDS_URL)
                .then((response) => (response.ok ? response.json() : {}))
                .catch(() => ({}));
        }

        return coordsPromise;
    }

    function loadStreetViews() {
        if (!streetViewPromise) {
            streetViewPromise = fetch(STREETVIEW_URL)
                .then((response) => (response.ok ? response.json() : {}))
                .catch(() => ({}));
        }

        return streetViewPromise;
    }

    function streetViewEmbedUrl(pano) {
        if (STREETVIEW_KEY) {
            return "https://www.google.com/maps/embed/v1/streetview" +
                `?key=${encodeURIComponent(STREETVIEW_KEY)}` +
                `&location=${pano.lat},${pano.lng}&heading=0&pitch=0&fov=${STREETVIEW_FOV}`;
        }

        return "https://www.google.com/maps/embed?origin=mfe&pb=" +
            `!6m6!1m5!2m2!1d${pano.lat}!2d${pano.lng}!4f-0!5f1`;
    }

    function streetViewCaption(pano) {
        const distance = Number(pano.distanceKm) || 0;
        const gap = distance < 1
            ? `${Math.max(10, Math.round(distance * 100) * 10)} m`
            : `${distance.toFixed(1).replace(".", ",")} km`;

        if (!pano.landmark) {
            return distance <= 0.15
                ? "Ảnh 360° công khai tại khu vực trung tâm đơn vị."
                : `Ảnh 360° công khai gần nhất, cách trung tâm đơn vị khoảng ${gap}.`;
        }

        return distance <= 0.15
            ? `Ảnh 360° công khai tại ${pano.landmark}.`
            : `Ảnh 360° công khai gần ${pano.landmark}, cách khoảng ${gap}.`;
    }

    function setupLocationModes(mapId) {
        const buttonMap = $("modeMap");
        const button360 = $("mode360");
        const mapPane = $("mapPane");
        const streetPane = $("streetViewPane");
        const frame = $("streetViewFrame");
        const caption = $("locationCaptionText");
        const mapLink = $("streetViewLink");

        if (!buttonMap || !button360) return;

        let loadedLocation = "";

        const setActive = (isStreet) => {
            mapPane.classList.toggle("hidden", isStreet);
            streetPane.classList.toggle("hidden", !isStreet);
            mapLink.classList.toggle("hidden", !isStreet);

            buttonMap.setAttribute("aria-pressed", String(!isStreet));
            button360.setAttribute("aria-pressed", String(isStreet));

            buttonMap.className = isStreet ? MODE_BUTTON_IDLE : MODE_BUTTON_ACTIVE;
            button360.className = isStreet ? MODE_BUTTON_ACTIVE : MODE_BUTTON_IDLE;
        };

        setActive(false);

        buttonMap.addEventListener("click", () => {
            setActive(false);
            caption.textContent = "Đơn vị được tô đỏ trên bản đồ hành chính";
        });

        button360.addEventListener("click", async () => {
            const panos = await loadStreetViews();
            const pano = panos[String(mapId)];

            if (!pano) {
                caption.textContent = "Đơn vị này chưa có ảnh 360° công khai trên Google Maps.";
                return;
            }

            const location = `${pano.lat},${pano.lng}`;

            if (loadedLocation !== location) {
                frame.src = streetViewEmbedUrl(pano);
                loadedLocation = location;
            }

            frame.title = `Ảnh 360° tại ${$("unitName")?.textContent || "đơn vị"}`;
            mapLink.href = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${location}`;
            caption.textContent = streetViewCaption(pano);

            setActive(true);
        });
    }

    function setupMiniMap(mapId) {
        const object = $("miniMap");

        if (!object) return;

        let attempts = 0;

        const paint = () => {
            const svgDocument = object.contentDocument;
            if (!svgDocument || !svgDocument.documentElement) return false;
            if (!svgDocument.querySelector("path")) return false;

            const svg = svgDocument.documentElement;

            svgDocument.querySelectorAll("path[id]").forEach((path) => {
                path.setAttribute("fill", "#E7DFD3");
                path.setAttribute("stroke", "#FFFFFF");
                path.setAttribute("stroke-width", "1.2");
            });

            svgDocument.querySelectorAll("path:not([id])").forEach((path) => {
                path.setAttribute("fill", "none");
                path.setAttribute("stroke", "#D8CFC2");
            });

            const target = svgDocument.getElementById(String(mapId));

            if (!target) return true;

            target.setAttribute("fill", "#A51F2B");
            target.setAttribute("stroke", "#801B25");
            target.setAttribute("stroke-width", "2");

            let box = null;

            try {
                box = target.getBBox();
            } catch (error) {
                box = null;
            }

            if (box && box.width > 0 && box.height > 0) {
                const padding = Math.max(box.width, box.height) * 0.8 + 20;

                svg.setAttribute(
                    "viewBox",
                    `${box.x - padding} ${box.y - padding} ` +
                    `${box.width + padding * 2} ${box.height + padding * 2}`
                );
            } else if (attempts++ < 12) {
                // Hình học của SVG chưa sẵn sàng ngay sau sự kiện load.
                window.requestAnimationFrame(paint);
            }

            return true;
        };

        if (!paint()) {
            object.addEventListener("load", () => paint(), { once: true });
        }
    }

    // =====================================================
    // LIGHTBOX
    // =====================================================

    function setupLightbox(gallery) {
        const modal = $("imageModal");
        const modalImage = $("modalImage");
        const modalCaption = $("modalImageCaption");

        if (!modal || !gallery.length) return () => { };

        const open = (index) => {
            const image = gallery[index];
            if (!image) return;

            modalImage.src = image.src;
            modalImage.alt = image.alt || image.caption || "";
            modalCaption.textContent = image.caption || "";

            modal.classList.remove("hidden");
            modal.classList.add("flex");
            requestAnimationFrame(() => modal.classList.add("opacity-100"));
        };

        const close = () => {
            modal.classList.remove("opacity-100");
            modal.classList.add("opacity-0");

            window.setTimeout(() => {
                modal.classList.add("hidden");
                modal.classList.remove("flex");
                modalImage.src = "";
            }, 200);
        };

        document.querySelectorAll("[data-gallery-index]").forEach((button) => {
            button.addEventListener("click", () => open(Number(button.dataset.galleryIndex)));
        });

        $("closeImageModal").addEventListener("click", close);

        modal.addEventListener("click", (event) => {
            if (event.target === modal) close();
        });

        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && !modal.classList.contains("hidden")) close();
        });

        return open;
    }

    // =====================================================
    // CHIA SẺ
    // =====================================================

    function setupShare(name) {
        const button = $("shareButton");

        if (!button) return;

        const original = button.innerHTML;

        button.addEventListener("click", async () => {
            const url = window.location.href;

            if (navigator.share) {
                try {
                    await navigator.share({ title: `${name} - Đà Nẵng`, url });
                    return;
                } catch (error) {
                    // Người dùng huỷ chia sẻ, tiếp tục sao chép liên kết.
                }
            }

            try {
                await navigator.clipboard.writeText(url);
                button.innerHTML =
                    `<i class="fa-solid fa-check" aria-hidden="true"></i> Đã sao chép`;
            } catch (error) {
                button.innerHTML =
                    `<i class="fa-solid fa-link" aria-hidden="true"></i> Sao chép thất bại`;
            }

            window.setTimeout(() => {
                button.innerHTML = original;
            }, 2200);
        });
    }

    init();
})();
