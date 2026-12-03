document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    // ========================================
    // CẤU HÌNH
    // ========================================

    const DATA_URL = "tinh-thanh.json";

    const $ = (id) => document.getElementById(id);

    const loadingState = $("loadingState");
    const errorState = $("errorState");
    const errorMessage = $("errorMessage");
    const pageContent = $("pageContent");

    // ========================================
    // ÂM THANH THEO TỈNH / THÀNH
    // ========================================

    let provinceAudio = null;

    const soundToggle = $("provinceSoundToggle");
    const soundIcon = $("provinceSoundIcon");

    function setupProvinceSound(province) {
        if (!soundToggle || !soundIcon) return;

        // Dừng và giải phóng âm thanh của tỉnh trước đó
        if (provinceAudio) {
            provinceAudio.pause();
            provinceAudio.currentTime = 0;
            provinceAudio = null;
        }

        const sounds = province?.sounds;

        // Hỗ trợ sounds là một chuỗi URL hoặc mảng các URL/đối tượng
        const soundItem = Array.isArray(sounds) ? sounds[0] : sounds;

        const soundSrc = typeof soundItem === "string"
            ? soundItem
            : soundItem?.src || soundItem?.url;

        if (!soundSrc) {
            soundToggle.classList.add("hidden");
            return;
        }

        soundToggle.classList.remove("hidden");

        provinceAudio = new Audio(soundSrc);
        provinceAudio.preload = "none";
        provinceAudio.loop = true;
        provinceAudio.volume = 0.5;

        function updateButton(isPlaying) {
            soundIcon.classList.toggle("fa-volume-high", isPlaying);
            soundIcon.classList.toggle("fa-volume-xmark", !isPlaying);

            soundToggle.setAttribute("aria-pressed", String(isPlaying));
            soundToggle.setAttribute(
                "aria-label",
                isPlaying ? "Tạm dừng âm thanh" : "Phát âm thanh"
            );
            soundToggle.title = isPlaying
                ? "Tạm dừng âm thanh"
                : "Phát âm thanh";
        }

        soundToggle.onclick = async () => {
            if (!provinceAudio) return;

            if (provinceAudio.paused) {
                try {
                    await provinceAudio.play();
                    updateButton(true);
                } catch (error) {
                    console.error("Không thể phát âm thanh tỉnh thành:", error);
                    updateButton(false);
                }
            } else {
                provinceAudio.pause();
                updateButton(false);
            }
        };

        provinceAudio.addEventListener("play", () => updateButton(true));
        provinceAudio.addEventListener("pause", () => updateButton(false));
        provinceAudio.addEventListener("ended", () => updateButton(false));

        updateButton(false);
    }

    // ========================================
    // HÀM TIỆN ÍCH
    // ========================================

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

    function isObject(value) {
        return value !== null &&
            typeof value === "object" &&
            !Array.isArray(value);
    }

    function getProvinceSlug() {
        const params = new URLSearchParams(window.location.search);

        return (
            params.get("province") ||
            params.get("slug") ||
            "bacninh"
        ).trim().toLowerCase();
    }

    function normalizeSlug(value) {
        return String(value ?? "")
            .trim()
            .toLowerCase()
            .replace(/\.html$/, "");
    }

    function showEmpty(container, message) {
        if (!container) return;

        container.innerHTML = `
            <p class="py-4 text-sm leading-6 text-vietnam-muted">
                ${escapeHTML(message)}
            </p>
        `;
    }

    function showError(message) {
        if (loadingState) loadingState.classList.add("hidden");
        if (pageContent) pageContent.classList.add("hidden");

        if (errorMessage) errorMessage.textContent = message;
        if (errorState) errorState.classList.remove("hidden");
    }

    function getAssetPath(path) {
        if (!path || typeof path !== "string") return "";

        const value = path.trim();

        if (!value) return "";

        // Giữ nguyên URL ảnh trực tuyến.
        if (/^https?:\/\//i.test(value)) return value;

        // Không chấp nhận các giao thức không cần thiết.
        if (/^(javascript|data|vbscript):/i.test(value)) return "";

        // Đường dẫn tuyệt đối từ thư mục gốc website.
        if (value.startsWith("/")) return value;

        // File template nằm trong pages/tinh-thanh/.
        // Đường dẫn tương đối trong JSON được tính từ thư mục gốc website.
        return "../../" + value.replace(/^\.\/+/, "");
    }

    function setText(id, value, fallback = "") {
        const element = $(id);
        if (!element) return;

        element.textContent =
            value !== undefined && value !== null && value !== ""
                ? String(value)
                : fallback;
    }

    function normalizeList(value) {
        if (Array.isArray(value)) return value;

        if (value === undefined || value === null || value === "") {
            return [];
        }

        return [value];
    }

    // ========================================
    // TÌM DỮ LIỆU TỈNH THÀNH
    // ========================================

    function findProvince(data, slug) {
        if (Array.isArray(data)) {
            return data.find((item) => {
                return normalizeSlug(item?.slug) === slug;
            }) || null;
        }

        if (isObject(data)) {
            // Trường hợp JSON là object chứa trực tiếp dữ liệu tỉnh.
            if (normalizeSlug(data.slug) === slug) {
                return data;
            }

            // Trường hợp JSON dạng { "bacninh": {...}, ... }.
            if (isObject(data[slug])) {
                return data[slug];
            }

            // Trường hợp dữ liệu nằm trong thuộc tính provinces.
            if (Array.isArray(data.provinces)) {
                return data.provinces.find((item) => {
                    return normalizeSlug(item?.slug) === slug;
                }) || null;
            }

            if (isObject(data.provinces) && isObject(data.provinces[slug])) {
                return data.provinces[slug];
            }

            // Dò theo slug trong object nếu key không phải slug.
            for (const value of Object.values(data)) {
                if (
                    isObject(value) &&
                    normalizeSlug(value.slug) === slug
                ) {
                    return value;
                }
            }
        }

        return null;
    }

    // ========================================
    // HIỂN THỊ THÔNG TIN CƠ BẢN
    // ========================================

    function renderProvinceHeader(province) {
        const name = province.name || "Tỉnh thành Việt Nam";

        setText("provinceName", name, name);
        setText("provinceTitle", name, name);
        setText("breadcrumbName", name, name);

        const title = province.title ||
            `${province.type || "Thông tin"} ${name} - Module Trải nghiệm 360`;

        document.title = title;

        const introduction =
            province.introduction ??
            province.description ??
            province.intro ??
            "";

        setText(
            "provinceIntroduction",
            introduction,
            `Cùng khám phá thông tin, địa lý, văn hóa và con người ${name}.`
        );
    }

    // ========================================
    // THÔNG TIN TỔNG QUAN
    // ========================================

    function renderFacts(facts) {
        const container = $("provinceFacts");
        if (!container) return;

        const list = normalizeList(facts).filter((item) => {
            if (isObject(item)) {
                return item.label && item.value !== undefined &&
                    item.value !== null && item.value !== "";
            }

            return item !== null && item !== undefined && item !== "";
        });

        if (!list.length) {
            showEmpty(container, "Chưa có thông tin tổng quan.");
            return;
        }

        container.innerHTML = list.map((item) => {
            let label;
            let value;

            if (isObject(item)) {
                label = item.label || item.name || item.title || "Thông tin";
                value = item.value ?? item.description ?? "";
            } else {
                label = "Thông tin";
                value = item;
            }

            return `
                <div class="grid grid-cols-1 gap-1 py-4 sm:grid-cols-[125px_1fr] sm:gap-4 sm:items-center">
    <dt class="text-sm font-semibold text-vietnam-muted">
${escapeHTML(label)}
    </dt>
    <dd class="text-sm font-medium leading-6 text-vietnam-ink">
${escapeHTML(value)}
    </dd>
</div>
            `;
        }).join("");
    }

    // ========================================
    // VỊ TRÍ ĐỊA LÝ
    // ========================================

    function renderGeography(geography) {
        const container = $("provinceGeography");
        if (!container) return;

        const list = normalizeList(geography).filter((item) => {
            if (isObject(item)) {
                const value = item.value ?? item.description ?? item.content;

                return item.label && value !== undefined &&
                    value !== null && value !== "";
            }

            return item !== null && item !== undefined && item !== "";
        });

        if (!list.length) {
            showEmpty(container, "Chưa có thông tin về vị trí địa lý.");
            return;
        }

        container.innerHTML = list.map((item) => {
            let label;
            let value;

            if (isObject(item)) {
                label = item.label || item.name || item.title || "Đặc điểm";
                value = item.value ?? item.description ?? item.content ?? "";
            } else {
                label = "Đặc điểm địa lý";
                value = item;
            }

            return `
                <div class="grid grid-cols-1 gap-1 py-4 sm:grid-cols-[125px_1fr] sm:gap-4 sm:items-center">
                    <dt class="text-sm font-semibold text-vietnam-muted">
                        ${escapeHTML(label)}
                    </dt>
                    <dd class="text-sm leading-6 text-vietnam-ink">
                        ${escapeHTML(value)}
                    </dd>
                </div>
            `;
        }).join("");
    }

    // ========================================
    // DÂN TỘC VÀ CON NGƯỜI
    // ========================================

    function renderEthnic(ethnic) {
        const container = $("provinceEthnic");
        if (!container) return;

        if (
            ethnic === undefined ||
            ethnic === null ||
            ethnic === ""
        ) {
            showEmpty(container, "Chưa có thông tin về dân tộc và con người.");
            return;
        }

        if (typeof ethnic === "string" || typeof ethnic === "number") {
            container.innerHTML = `
                <p>${escapeHTML(ethnic)}</p>
            `;
            return;
        }

        const list = normalizeList(ethnic);

        if (!list.length) {
            showEmpty(container, "Chưa có thông tin về dân tộc và con người.");
            return;
        }

        container.innerHTML = list.map((item) => {
            if (isObject(item)) {
                const title =
                    item.title ||
                    item.name ||
                    item.label ||
                    "";

                const description =
                    item.description ||
                    item.value ||
                    item.content ||
                    "";

                return `
                    <div class="rounded-xl border border-stone-200 bg-white p-4">
                        ${title ? `
                            <h4 class="font-bold text-vietnam-ink">
                                ${escapeHTML(title)}
                            </h4>
                        ` : ""}

                        ${description ? `
                            <p class="mt-2 whitespace-pre-line leading-7 text-vietnam-muted">
                                ${escapeHTML(description)}
                            </p>
                        ` : ""}
                    </div>
                `;
            }

            return `
                <p class="whitespace-pre-line">${escapeHTML(item)}</p>
            `;
        }).join("");
    }

    // ========================================
    // KINH TẾ
    // ========================================

    function renderEconomy(economy) {
        const container = $("provinceEconomy");
        if (!container) return;

        if (
            economy === undefined ||
            economy === null ||
            economy === ""
        ) {
            showEmpty(container, "Chưa có thông tin về kinh tế.");
            return;
        }

        const list = normalizeList(economy).filter(Boolean);

        if (!list.length) {
            showEmpty(container, "Chưa có thông tin về kinh tế.");
            return;
        }

        container.innerHTML = list.map((item) => {
            if (isObject(item)) {
                const title =
                    item.title ||
                    item.name ||
                    item.label ||
                    "";

                const description =
                    item.description ||
                    item.value ||
                    item.content ||
                    "";

                return `
        <div class="border-b border-stone-200 py-4 first:pt-0 last:border-b-0 last:pb-0">
            ${title ? `
                <h4 class="font-bold text-vietnam-ink">
                    ${escapeHTML(title)}
                </h4>
            ` : ""}

            ${description ? `
                <p class="${title ? "mt-1" : ""} text-sm leading-7 text-vietnam-muted">
                    ${escapeHTML(description)}
                </p>
            ` : ""}
        </div>
    `;
            }

            return `
    <p class="text-sm leading-7 text-vietnam-muted">
        ${escapeHTML(item)}
    </p>
`;
        }).join("");
    }

    // ========================================
    // VĂN HÓA
    // ========================================

    function renderCulture(culture) {
        const descriptionContainer = $("provinceCultureDescription");
        const highlightsContainer = $("provinceCultureHighlights");

        if (!isObject(culture)) {
            if (descriptionContainer) {
                showEmpty(descriptionContainer, "Chưa có thông tin mô tả văn hóa.");
            }

            if (highlightsContainer) {
                highlightsContainer.innerHTML = "";
            }

            return;
        }

        const description = normalizeList(
            culture.description ||
            culture.introduction ||
            culture.content
        ).filter((item) =>
            item !== null && item !== undefined && item !== ""
        );

        if (descriptionContainer) {
            if (description.length) {
                descriptionContainer.classList.add("space-y-3");
                descriptionContainer.innerHTML = description
                    .map((paragraph) => `
                        <p class="whitespace-pre-line">${escapeHTML(paragraph)}</p>
                    `)
                    .join("");
            } else {
                showEmpty(descriptionContainer, "Chưa có phần mô tả văn hóa.");
            }
        }

        const highlights = normalizeList(
            culture.highlights ||
            culture.features ||
            culture.items
        ).filter(Boolean);

        if (!highlightsContainer) return;

        if (!highlights.length) {
            highlightsContainer.innerHTML = "";
            return;
        }

        highlightsContainer.innerHTML = highlights.map((item, index) => {
            let title = "";
            let descriptionText = "";

            if (isObject(item)) {
                title = item.title || item.name || item.label || "";
                descriptionText =
                    item.description ||
                    item.content ||
                    item.value ||
                    "";
            } else {
                descriptionText = String(item);
            }

            return `
                <div class="flex gap-3 rounded-xl border border-stone-200 bg-white p-4">
                    <div class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-vietnam-light text-vietnam-red text-sm">
                        ${index + 1}
                    </div>

                    <div class="min-w-0">
                        ${title ? `
                            <h4 class="font-bold text-vietnam-ink">
                                ${escapeHTML(title)}
                            </h4>
                        ` : ""}

                        ${descriptionText ? `
                            <p class="mt-1 text-sm leading-6 text-vietnam-muted">
                                ${escapeHTML(descriptionText)}
                            </p>
                        ` : ""}
                    </div>
                </div>
            `;
        }).join("");
    }

    // ========================================
    // BẢN ĐỒ
    // ========================================

    function renderMap(mapUrl) {
        const mapCard = $("mapCard");
        const iframe = $("provinceMap");
        const openMapLink = $("openMapLink");

        if (!mapCard || !iframe || !openMapLink) return;

        if (!mapUrl || typeof mapUrl !== "string") {
            mapCard.classList.add("hidden");
            return;
        }

        try {
            const url = new URL(mapUrl);

            const allowedHosts = [
                "www.google.com",
                "google.com",
                "maps.google.com",
                "maps.app.goo.gl",
                "goo.gl"
            ];

            const isAllowedHost = allowedHosts.some((host) => {
                return url.hostname === host ||
                    url.hostname.endsWith("." + host);
            });

            if (
                url.protocol !== "https:" ||
                !isAllowedHost
            ) {
                mapCard.classList.add("hidden");
                return;
            }

            iframe.src = url.href;
            openMapLink.href = url.href;
            mapCard.classList.remove("hidden");
        } catch (error) {
            mapCard.classList.add("hidden");
        }
    }

    // ========================================
    // THƯ VIỆN HÌNH ẢNH
    // ========================================

    function getGalleryImage(item) {
        if (typeof item === "string") {
            return {
                src: item,
                alt: ""
            };
        }

        if (!isObject(item)) return null;

        return {
            src: item.src || item.url || item.image || item.path || "",
            alt: item.alt || item.title || item.caption || ""
        };
    }

    function renderGallery(gallery) {
        const container = $("provinceGallery");
        const galleryCard = $("galleryCard");

        if (!container || !galleryCard) return;

        const images = normalizeList(gallery)
            .map(getGalleryImage)
            .filter((item) => item && item.src)
            .map((item) => ({
                src: getAssetPath(item.src),
                alt: item.alt || ""
            }))
            .filter((item) => item.src);

        if (!images.length) {
            galleryCard.classList.add("hidden");
            return;
        }

        galleryCard.classList.remove("hidden");

        container.innerHTML = images.map((item, index) => {
            const src = escapeHTML(item.src);
            const alt = escapeHTML(item.alt || `Hình ảnh ${index + 1}`);

            return `
                <button
                    type="button"
                    class="gallery-card group relative overflow-hidden rounded-2xl border border-stone-200 bg-white text-left shadow-sm transition hover:-translate-y-1 hover:shadow-soft"
                    data-gallery-index="${index}"
                    aria-label="Xem hình ảnh ${index + 1}">

                    <div class="relative aspect-[4/3] overflow-hidden bg-stone-100">
                        <img
                            src="${src}"
                            alt="${alt}"
                            loading="lazy"
                            class="gallery-image h-full w-full object-cover"
                            onerror="this.closest('.gallery-card').classList.add('hidden')">

                        <div class="absolute inset-0 flex items-center justify-center bg-black/0 transition group-hover:bg-black/20">
                            <span class="flex h-11 w-11 scale-90 items-center justify-center rounded-full bg-white/90 text-vietnam-red opacity-0 shadow-lg transition group-hover:scale-100 group-hover:opacity-100">
                                <i class="fa-solid fa-magnifying-glass-plus"></i>
                            </span>
                        </div>
                    </div>

                </button>
            `;
        }).join("");

        container.querySelectorAll("[data-gallery-index]").forEach((button) => {
            button.addEventListener("click", () => {
                const index = Number(button.dataset.galleryIndex);
                const image = images[index];

                if (image) openImageModal(image.src, image.alt);
            });
        });
    }

    // ========================================
    // MODAL XEM ẢNH
    // ========================================

    const imageModal = $("imageModal");
    const modalImage = $("modalImage");
    const modalImageCaption = $("modalImageCaption");
    const closeImageModalButton = $("closeImageModal");

    let previousFocusedElement = null;

    function openImageModal(src, alt) {
        if (!imageModal || !modalImage) return;

        previousFocusedElement = document.activeElement;

        modalImage.src = src;
        modalImage.alt = alt || "Hình ảnh địa phương";

        if (modalImageCaption) {
            modalImageCaption.textContent = alt || "";
        }

        imageModal.classList.remove("hidden");
        imageModal.classList.add("flex");

        requestAnimationFrame(() => {
            imageModal.classList.remove("opacity-0");
        });

        document.body.classList.add("overflow-hidden");

        if (closeImageModalButton) {
            closeImageModalButton.focus();
        }
    }

    function closeImageModal() {
        if (!imageModal) return;

        imageModal.classList.add("opacity-0");

        window.setTimeout(() => {
            imageModal.classList.add("hidden");
            imageModal.classList.remove("flex");

            if (modalImage) {
                modalImage.src = "";
            }

            document.body.classList.remove("overflow-hidden");

            if (previousFocusedElement &&
                typeof previousFocusedElement.focus === "function") {
                previousFocusedElement.focus();
            }
        }, 200);
    }

    if (closeImageModalButton) {
        closeImageModalButton.addEventListener("click", closeImageModal);
    }

    if (imageModal) {
        imageModal.addEventListener("click", (event) => {
            if (event.target === imageModal) {
                closeImageModal();
            }
        });
    }

    document.addEventListener("keydown", (event) => {
        if (
            event.key === "Escape" &&
            imageModal &&
            !imageModal.classList.contains("hidden")
        ) {
            closeImageModal();
        }
    });

    // ========================================
    // RENDER TOÀN BỘ TRANG
    // ========================================

    function renderProvince(province) {
        renderProvinceHeader(province);

        renderFacts(province.facts);
        renderGeography(province.geography);
        renderEthnic(province.ethnic);
        renderEconomy(province.economy);
        renderCulture(province.culture);

        renderMap(province.mapUrl);

        renderGallery(
            province.gallery ||
            province.images ||
            []
        );

        if (loadingState) loadingState.classList.add("hidden");
        if (errorState) errorState.classList.add("hidden");
        if (pageContent) pageContent.classList.remove("hidden");
        // Thiết lập âm thanh theo dữ liệu tỉnh
        setupProvinceSound(province);
    }

    // ========================================
    // KHỞI TẠO
    // ========================================

    async function init() {
        const slug = getProvinceSlug();

        try {
            const response = await fetch(DATA_URL, {
                headers: {
                    "Accept": "application/json"
                }
            });

            if (!response.ok) {
                throw new Error(
                    `Không tải được dữ liệu (HTTP ${response.status}).`
                );
            }

            const data = await response.json();
            const province = findProvince(data, slug);

            if (!province) {
                throw new Error(
                    `Không tìm thấy dữ liệu cho tỉnh thành "${slug}".`
                );
            }

            renderProvince(province);
        } catch (error) {
            console.error("Lỗi tải dữ liệu tỉnh thành:", error);

            showError(
                error.message ||
                "Không thể tải dữ liệu tỉnh thành. Vui lòng thử lại."
            );
        }
    }

    init();
});
