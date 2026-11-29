// stock_entry.js
// Protect page
const currentUser = getCurrentUser();

if (!currentUser)
    window.location.replace("index.html");

let materialsData = [];
let rowCount = 0;
let confirmModalInstance = null;

document.addEventListener('DOMContentLoaded', async () => {
    const hasAccess = checkUserAccess(['ADMIN', 'FM', 'AFM', 'STORE']);
    if (!hasAccess) return;

    // User information is handled by navigation.js
    confirmModalInstance = new bootstrap.Modal(document.getElementById('confirmStockModal'));
    document.getElementById('invoiceDate').value = new Date().toISOString().split('T')[0];


// Load materials first
await loadMaterials();

// Create first material row automatically
addRow();

    // Event Listeners
    document.getElementById('btnAddRow').addEventListener('click', () => addRow());
    document.getElementById('transportationCost').addEventListener('input', calculateGrandTotal);
    document.getElementById('roundOff').addEventListener('input',calculateGrandTotal);
    document.getElementById('isCashBill').addEventListener('change', updateInvoiceRequirement);
    updateInvoiceRequirement();
    document.getElementById('stockEntryForm').addEventListener('submit', openConfirmationModal);
    document.getElementById('btnConfirmSave').addEventListener('click', saveStockEntry);
    
    // Excel Import/Export Listeners
    document.getElementById('btnDownloadTemplate').addEventListener('click', downloadExcelTemplate);
    document.getElementById('btnProcessExcel').addEventListener('click', processExcelUpload);
});

// --- DATA LOADING ---
async function loadMaterials() {
    try {
        const { data, error } = await supabase
.from('materials')
.select(`
    id,
    material_name,
    material_code,
    department_id,
    category,
    brand,
    item_type,
    item_size,
    specification,
    unit,
    unit_cost,
    gst_type,
    gst_percentage,
    departments(
        department_name
    )
`)
.order('material_name', { ascending: true });
            
        if (error) throw error;
        
        if (!data || data.length === 0) {
            showAlert("No materials found in database. Please add materials in Master Data first.", "warning");
        }
        
        materialsData = data;
    } catch (error) {
        console.error("Supabase Error Loading Materials:", error.message);
        showAlert(`Database Error: ${error.message}. Please check Supabase Table settings.`, "error");
    }
}
// ====================================================
// HTML ESCAPE HELPER
// ====================================================

function escapeHtml(value) {

    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

}

// ====================================================
// DYNAMIC ROWS & CALCULATIONS
// SEARCHABLE MATERIAL SELECTION
// ====================================================

function addRow(prefillData = null) {

    rowCount++;


    const currentRow =
        rowCount;


    const tbody =
        document.getElementById(
            'stockEntryItems'
        );


    const tr =
        document.createElement('tr');


    tr.id =
        `row-${currentRow}`;


    // ==================================================
    // BUILD MATERIAL OPTIONS
    // ==================================================

    let optionsHtml =
        '<option value="" selected disabled>Select Material...</option>';


    materialsData.forEach(
        mat => {

            const details = [

                mat.material_code,
                mat.material_name,
                mat.brand,
                mat.item_type,
                mat.item_size,
                mat.specification

            ]
            .filter(
                value =>
                    String(
                        value ?? ""
                    ).trim() !== ""
            )
            .join(" | ");


            optionsHtml += `

                <option
                    value="${mat.id}"
                    data-search="${escapeHtml(
                        [
                            mat.material_code,
                            mat.material_name,
                            mat.brand
                        ]
                        .filter(
                            value =>
                                String(
                                    value ?? ""
                                ).trim() !== ""
                        )
                        .join(" ")
                    )}"
                >
                    ${escapeHtml(details)}
                </option>

            `;

        }
    );


    // ==================================================
    // CREATE ROW
    // ==================================================

    tr.innerHTML = `

        <td class="align-middle fw-bold text-muted">
            ${currentRow}
        </td>


        <td>

            <!-- MATERIAL SEARCH -->

            <input
                type="text"
                class="form-control form-control-sm mb-1 material-search"
                id="material-search-${currentRow}"
                placeholder="Search code / material / brand..."
                autocomplete="off"
            >


            <!-- MATERIAL SELECT -->

            <select
                class="form-select form-select-sm item-select"
                required
                id="material-${currentRow}"
            >

                ${optionsHtml}

            </select>

        </td>


        <td>

            <input
                type="number"
                class="form-control form-control-sm item-row-input mx-auto qty-input"
                required
                min="1"
                id="qty-${currentRow}"
                oninput="calculateRowTotal(${currentRow})"
            >

        </td>


        <td
            class="align-middle text-center fw-bold"
            id="unit-${currentRow}"
        >
            -
        </td>


        <td>

            <input
                type="number"
                step="0.01"
                class="form-control form-control-sm item-row-input mx-auto price-input"
                required
                min="0"
                id="price-${currentRow}"
                oninput="calculateRowTotal(${currentRow})"
                onkeydown="handleEnterKey(event, ${currentRow})"
            >

        </td>



<td class="align-middle">

    <div
        class="fw-bold gst-amount"
        id="gst-amount-${currentRow}"
    >
        ₹ 0.00
    </div>


    <input
        type="number"
        step="0.01"
        class="form-control form-control-sm gst-input mt-1 mx-auto"
        id="gst-${currentRow}"
value="18"
        min="0"
        max="100"
        style="max-width:75px; font-size:11px;"
        title="GST Percentage"
        oninput="calculateRowTotal(${currentRow})"
        onkeydown="handleEnterKey(event, ${currentRow})"
    >

</td>

        <td
            class="align-middle fw-bold row-total"
            id="total-${currentRow}"
            data-value="0"
        >
            ₹ 0.00
        </td>
        <td>
            <input type="number" step="0.01" min="0.01"
                class="form-control form-control-sm item-row-input mx-auto sales-input"
                id="sales-${currentRow}" aria-label="Sales price per unit"
                oninput="this.dataset.manual = this.value === '' ? '' : 'true'; calculateRowTotal(${currentRow})">
            <select id="sales-gst-type-${currentRow}" class="form-select form-select-sm mt-1"
                aria-label="Sales GST type" onchange="calculateRowTotal(${currentRow})">
                <option value="INCLUDED" selected>GST Inclusive</option>
                <option value="EXCLUDED">GST Exclusive</option>
            </select>
            <small class="text-muted d-block" id="sales-gross-${currentRow}">Incl. GST: ₹0.00 / unit</small>
        </td>


        <td class="align-middle">

            <button
                type="button"
                class="btn btn-sm btn-outline-danger"
                onclick="removeRow(${currentRow})"
                aria-label="Remove material row ${currentRow}"
                title="Remove material row"
            >

                <i class="fa-solid fa-trash"></i>

            </button>

        </td>

    `;


    tbody.appendChild(tr);


    // ==================================================
    // MATERIAL SELECT CHANGE
    // ==================================================

    const materialSelect =
        document.getElementById(
            `material-${currentRow}`
        );


    materialSelect.addEventListener(
        "change",
        function () {

            const material =
                materialsData.find(
                    m =>
                        m.id == this.value
                );


            document.getElementById(
                `unit-${currentRow}`
            ).innerText =
                material?.unit || "-";


            // Put selected material name in search box
            // so the user can clearly see what was selected.

            if (material) {

                document.getElementById(
                    `material-search-${currentRow}`
                ).value =
                    [
                        material.material_code,
                        material.material_name,
                        material.brand
                    ]
                    .filter(
                        value =>
                            String(
                                value ?? ""
                            ).trim() !== ""
                    )
                    .join(" | ");

            }

        }
    );


    // ==================================================
    // MATERIAL SEARCH
    // ==================================================

    const materialSearch =
        document.getElementById(
            `material-search-${currentRow}`
        );


    materialSearch.addEventListener(
        "input",
        function () {

            filterMaterialOptions(
                currentRow,
                this.value
            );

        }
    );


    // ==================================================
    // EXCEL PREFILL
    // ==================================================

    if (prefillData) {

        const matMatch =
            materialsData.find(
                m =>
                    m.id ==
                    prefillData.Material_ID
            );


        if (matMatch) {

            materialSelect.value =
                matMatch.id;


            materialSelect.dispatchEvent(
                new Event("change")
            );

        }


        document.getElementById(
            `qty-${currentRow}`
        ).value =
            prefillData.Quantity || 0;


        document.getElementById(
            `price-${currentRow}`
        ).value =
            prefillData.Unit_Price || 0;


        if (prefillData.GST_Percentage != null && prefillData.GST_Percentage !== '') {
            document.getElementById(`gst-${currentRow}`).value = prefillData.GST_Percentage;
        }
        document.getElementById(`sales-gst-type-${currentRow}`).value = prefillData.Sales_GST_Type || 'INCLUDED';
        const sales = document.getElementById(`sales-${currentRow}`);
        if (prefillData.Sales_Price != null && prefillData.Sales_Price !== '') {
            sales.value = prefillData.Sales_Price;
            sales.dataset.manual = 'true';
        }
        calculateRowTotal(currentRow);
    }
}


// ====================================================
// FILTER MATERIAL OPTIONS
// SEARCH BY:
// MATERIAL CODE
// MATERIAL NAME
// BRAND
// ====================================================

function filterMaterialOptions(
    rowId,
    searchText
) {

    const select =
        document.getElementById(
            `material-${rowId}`
        );


    if (!select) {
        return;
    }


    const search =
        String(
            searchText || ""
        )
        .trim()
        .toLowerCase();


    const options =
        select.querySelectorAll(
            "option"
        );


    options.forEach(
        option => {

            // Keep placeholder visible

            if (!option.value) {

                option.style.display =
                    "";

                return;

            }


            const searchableText =
                String(
                    option.dataset.search || ""
                )
                .toLowerCase();


            if (
                !search ||
                searchableText.includes(
                    search
                )
            ) {

                option.style.display =
                    "";

            }
            else {

                option.style.display =
                    "none";

            }

        }
    );


    // ------------------------------------------------
    // If current selected material no longer matches,
    // clear the selection.
    // ------------------------------------------------

    const selectedOption =
        select.options[
            select.selectedIndex
        ];


    if (
        selectedOption &&
        selectedOption.value
    ) {

        const selectedSearch =
            String(
                selectedOption.dataset.search || ""
            )
            .toLowerCase();


        if (
            search &&
            !selectedSearch.includes(
                search
            )
        ) {

            select.value =
                "";

            document.getElementById(
                `unit-${rowId}`
            ).innerText =
                "-";

        }

    }

}

// ====================================================
// DYNAMIC ROWS
// SINGLE-LINE SEARCHABLE MATERIAL FIELD
// ====================================================

function addRow(prefillData = null) {

    rowCount++;

    const currentRow =
        rowCount;

    const tbody =
        document.getElementById(
            "stockEntryItems"
        );

    const tr =
        document.createElement("tr");

    tr.id =
        `row-${currentRow}`;


    // ==================================================
    // ROW HTML
    // ==================================================

    tr.innerHTML = `

        <td class="align-middle fw-bold text-muted">
            ${currentRow}
        </td>


       <td
    style="
        position:relative;
        min-width:320px;
        z-index:100;
    "
>

            <input
                type="text"
                class="form-control form-control-sm material-search"
                id="material-search-${currentRow}"
                placeholder="Search code / material / brand..."
                autocomplete="off"
                required
            >


            <!-- Hidden actual material ID -->

            <input
                type="hidden"
                id="material-${currentRow}"
                class="item-select"
            >


            <!-- Search Results -->

            <div
                id="material-results-${currentRow}"
                class="material-search-results"
                style="
                    display:none;
                    position:absolute;
                    left:0;
                    right:0;
                    top:100%;
                    z-index:1050;
                    background:#fff;
                    border:1px solid #ced4da;
                    border-radius:0 0 4px 4px;
                    max-height:260px;
                    overflow-y:auto;
                    box-shadow:0 4px 10px rgba(0,0,0,0.12);
                "
            >
            </div>

        </td>


        <td>

            <input
                type="number"
                class="form-control form-control-sm item-row-input mx-auto qty-input"
                required
                min="1"
                id="qty-${currentRow}"
                oninput="calculateRowTotal(${currentRow})"
            >

        </td>


        <td
            class="align-middle text-center fw-bold"
            id="unit-${currentRow}"
        >
            -
        </td>


        <td>

            <input
                type="number"
                step="0.01"
                class="form-control form-control-sm item-row-input mx-auto price-input"
                required
                min="0"
                id="price-${currentRow}"
                oninput="calculateRowTotal(${currentRow})"
                onkeydown="handleEnterKey(event, ${currentRow})"
            >

        </td>




        <td class="align-middle">

    <!-- Calculated GST Amount -->

    <div
        class="fw-bold gst-amount"
        id="gst-amount-${currentRow}"
    >
        ₹ 0.00
    </div>


    <!-- Manual GST Percentage -->

    <input
        type="number"
        step="0.01"
        class="form-control form-control-sm gst-input mt-1 mx-auto"
        id="gst-${currentRow}"
        value="18"
        min="0"
        max="100"
        style="max-width:75px; font-size:11px;"
        title="GST Percentage"
        oninput="calculateRowTotal(${currentRow})"
        onkeydown="handleEnterKey(event, ${currentRow})"
    >

</td>


        <td
            class="align-middle fw-bold row-total"
            id="total-${currentRow}"
            data-value="0"
        >
            ₹ 0.00
        </td>
        <td>
            <input type="number" step="0.01" min="0.01"
                class="form-control form-control-sm item-row-input mx-auto sales-input"
                id="sales-${currentRow}" aria-label="Sales price per unit"
                oninput="this.dataset.manual = this.value === '' ? '' : 'true'; calculateRowTotal(${currentRow})">
            <select id="sales-gst-type-${currentRow}" class="form-select form-select-sm mt-1"
                aria-label="Sales GST type" onchange="calculateRowTotal(${currentRow})">
                <option value="INCLUDED" selected>GST Inclusive</option>
                <option value="EXCLUDED">GST Exclusive</option>
            </select>
            <small class="text-muted d-block" id="sales-gross-${currentRow}">Incl. GST: ₹0.00 / unit</small>
        </td>


        <td class="align-middle">

            <button
                type="button"
                class="btn btn-sm btn-outline-danger"
                onclick="removeRow(${currentRow})"
                aria-label="Remove material row ${currentRow}"
                title="Remove material row"
            >

                <i class="fa-solid fa-trash"></i>

            </button>

        </td>

    `;


    tbody.appendChild(tr);


    // ==================================================
    // SEARCH INPUT
    // ==================================================

    const searchInput =
        document.getElementById(
            `material-search-${currentRow}`
        );


    searchInput.addEventListener(
        "input",
        function () {

            searchMaterials(
                currentRow,
                this.value
            );

        }
    );


    // ==================================================
    // CLOSE RESULTS WHEN CLICKING OUTSIDE
    // ==================================================

    document.addEventListener(
        "click",
        function(event) {

            const results =
                document.getElementById(
                    `material-results-${currentRow}`
                );


            if (!results)
                return;


            if (
                !searchInput.contains(
                    event.target
                ) &&
                !results.contains(
                    event.target
                )
            ) {

                results.style.display =
                    "none";

            }

        }
    );


    // ==================================================
    // EXCEL PREFILL
    // ==================================================

    if (prefillData) {

        const matMatch =
            materialsData.find(
                m =>
                    m.id ==
                    prefillData.Material_ID
            );


        if (matMatch) {

            selectMaterial(
                currentRow,
                matMatch
            );

        }


        document.getElementById(
            `qty-${currentRow}`
        ).value =
            prefillData.Quantity || 0;


        document.getElementById(
            `price-${currentRow}`
        ).value =
            prefillData.Unit_Price || 0;


        if (prefillData.GST_Percentage != null && prefillData.GST_Percentage !== '') {
            document.getElementById(`gst-${currentRow}`).value = prefillData.GST_Percentage;
        }
        document.getElementById(`sales-gst-type-${currentRow}`).value = prefillData.Sales_GST_Type || 'INCLUDED';
        const sales = document.getElementById(`sales-${currentRow}`);
        if (prefillData.Sales_Price != null && prefillData.Sales_Price !== '') {
            sales.value = prefillData.Sales_Price;
            sales.dataset.manual = 'true';
        }
        calculateRowTotal(currentRow);
    }
}


// ====================================================
// SEARCH MATERIAL
// DROPDOWN ESCAPES TABLE OVERFLOW
// SHOW 5 RESULTS AT A TIME
// SEARCH BY CODE + NAME + BRAND
// ====================================================

function searchMaterials(
    rowId,
    searchText
) {

    const results =
        document.getElementById(
            `material-results-${rowId}`
        );

    const searchInput =
        document.getElementById(
            `material-search-${rowId}`
        );


    if (!results || !searchInput) {
        return;
    }


    const search =
        String(
            searchText || ""
        )
        .trim()
        .toLowerCase();


    // ==================================================
    // NOTHING TYPED
    // ==================================================

    if (!search) {

        results.innerHTML = "";

        results.style.display =
            "none";

        return;

    }


    // ==================================================
    // FIND MATCHING MATERIALS
    // ==================================================

    const matches =
        materialsData
            .filter(
                material => {

                    const code =
                        String(
                            material.material_code || ""
                        )
                        .toLowerCase();


                    const name =
                        String(
                            material.material_name || ""
                        )
                        .toLowerCase();


                    const brand =
                        String(
                            material.brand || ""
                        )
                        .toLowerCase();


                    return (

                        code.includes(search)

                        ||

                        name.includes(search)

                        ||

                        brand.includes(search)

                    );

                }
            )
            .slice(0, 50);


    // ==================================================
    // NO MATCH
    // ==================================================

    if (
        matches.length === 0
    ) {

        results.innerHTML = `

            <div
                style="
                    padding:9px 12px;
                    background:#fff;
                    color:#6c757d;
                    font-size:13px;
                "
            >
                No matching material found.
            </div>

        `;

        results.style.display =
            "block";

    }
    else {

        // Clear old results

        results.innerHTML = "";


        // ==================================================
        // MOVE DROPDOWN TO BODY
        // THIS PREVENTS TABLE OVERFLOW FROM CLIPPING IT
        // ==================================================

        if (
            results.parentElement !==
            document.body
        ) {

            document.body.appendChild(
                results
            );

        }


        // ==================================================
        // FIXED POSITION
        // ==================================================

        const rect =
            searchInput.getBoundingClientRect();


        results.style.position =
            "fixed";


        results.style.left =
            `${rect.left}px`;


        results.style.top =
            `${rect.bottom + 2}px`;


        results.style.width =
            `${rect.width}px`;


        results.style.minWidth =
            `${rect.width}px`;


        results.style.maxHeight =
            "180px";


        results.style.overflowY =
            "auto";


        results.style.overflowX =
            "hidden";


        results.style.background =
            "#ffffff";


        results.style.border =
            "1px solid #ced4da";


        results.style.borderRadius =
            "4px";


        results.style.boxShadow =
            "0 4px 12px rgba(0,0,0,0.18)";


        results.style.zIndex =
            "2147483647";


        results.style.display =
            "block";


        // ==================================================
        // CREATE RESULT ITEMS
        // ==================================================

matches.forEach(
    material => {

        const option =
            document.createElement(
                "div"
            );


        option.className =
            "material-search-option";


        option.style.display =
            "block";


        option.style.width =
            "100%";


        option.style.boxSizing =
            "border-box";


        option.style.padding =
            "8px 12px";


        option.style.background =
            "#ffffff";


        option.style.color =
            "#212529";


        option.style.fontSize =
            "13px";


        option.style.lineHeight =
            "1.35";


        option.style.cursor =
            "pointer";


        option.style.borderBottom =
            "1px solid #eeeeee";


        // ==================================================
        // BUILD SAME DETAILS STYLE AS CURRENT STOCK
        // ==================================================

        const materialDetails = [

            `Category: ${
                material.category || "-"
            }`,

            `Brand: ${
                material.brand || "-"
            }`,

            `Type: ${
                material.item_type || "-"
            }`,

            `Size: ${
                material.item_size || "-"
            }`,

            `Specification: ${
                material.specification || "-"
            }`

        ].join(" | ");


        option.innerHTML = `

            <div
                style="
                    font-weight:600;
                    color:#212529;
                    margin-bottom:3px;
                "
            >
                ${escapeHtml(
                    material.material_code || "-"
                )}
                |
                ${escapeHtml(
                    material.material_name || "-"
                )}
            </div>


            <div
                style="
                    font-size:11px;
                    color:#6c757d;
                    white-space:normal;
                    line-height:1.35;
                "
            >
                ${escapeHtml(
                    materialDetails
                )}
            </div>

        `;


        // ==================================================
        // HOVER
        // ==================================================

        option.addEventListener(
            "mouseenter",
            function() {

                this.style.background =
                    "#f1f7ff";

            }
        );


        option.addEventListener(
            "mouseleave",
            function() {

                this.style.background =
                    "#ffffff";

            }
        );


        // ==================================================
        // SELECT MATERIAL
        // ==================================================

        option.addEventListener(
            "click",
            function() {

                selectMaterial(
                    rowId,
                    material
                );

            }
        );


        results.appendChild(
            option
        );

    }
);
    }

    // ==================================================
    // POSITION AGAIN
    // ==================================================

    const rect =
        searchInput.getBoundingClientRect();


    let top =
        rect.bottom + 2;


    // If there isn't enough space below,
    // show the list above the search field.

    if (
        top + 180 >
        window.innerHeight
    ) {

        top =
            rect.top - 182;

    }


    results.style.left =
        `${rect.left}px`;


    results.style.top =
        `${top}px`;


    results.style.width =
        `${rect.width}px`;


    results.style.maxHeight =
        "180px";


    results.style.display =
        "block";

}


// ====================================================
// SELECT MATERIAL
// ====================================================

function selectMaterial(
    rowId,
    material
) {

    if (!material)
        return;


    // Actual material ID

    document.getElementById(
        `material-${rowId}`
    ).value =
        material.id;


    // Display text

    document.getElementById(
        `material-search-${rowId}`
    ).value =
        [

            material.material_code,
            material.material_name,
            material.brand

        ]
        .filter(
            value =>
                String(
                    value ?? ""
                ).trim() !== ""
        )
        .join(" | ");


    // Unit

    document.getElementById(
        `unit-${rowId}`
    ).innerText =
        material.unit || "-";


    // Stock entry uses pre-GST prices. Seed blank fields from the master and
    // keep the invoice GST rate visible/editable for the vendor bill.
    const gstInput = document.getElementById(`gst-${rowId}`);
    if (material.gst_percentage != null) gstInput.value = material.gst_percentage;
    const priceInput = document.getElementById(`price-${rowId}`);
    if (priceInput.value === '' && Number(material.unit_cost) > 0) {
        const divisor = String(material.gst_type).toUpperCase() === 'INCLUDED'
            ? 1 + Number(gstInput.value || 0) / 100 : 1;
        priceInput.value = (Number(material.unit_cost) / divisor).toFixed(2);
    }
    calculateRowTotal(rowId);

    // Hide results

    const results =
        document.getElementById(
            `material-results-${rowId}`
        );


    if (results) {

        results.innerHTML =
            "";

        results.style.display =
            "none";

    }

}

function removeRow(rowId) {
    const row = document.getElementById(`row-${rowId}`);
    if (!row) return;

    row.remove();
    calculateGrandTotal();
}

function handleEnterKey(event, currentId) {
    if (event.key === 'Enter') {
        event.preventDefault();
        addRow();
        setTimeout(() => document.getElementById(`material-${rowCount}`).focus(), 50);
    }
}

function salesGstType(id) {
    return document.getElementById(`sales-gst-type-${id}`).value || 'INCLUDED';
}
function defaultSalesPrice(price, gst, type) {
    return type === 'INCLUDED' ? window.RvrgSales.gross(price, 'EXCLUDED', gst) : price;
}
function syncSalesPrice(id) {
    const purchase = document.getElementById(`price-${id}`);
    const sales = document.getElementById(`sales-${id}`);
    if (!sales) return;
    const gst = Number(document.getElementById(`gst-${id}`).value) || 0;
    const type = salesGstType(id);
    if (!sales.dataset.manual) sales.value = purchase.value === '' ? '' : defaultSalesPrice(Number(purchase.value), gst, type);
    const gross = window.RvrgSales.gross(sales.value, type, gst);
    const preview = document.getElementById(`sales-gross-${id}`);
    if (preview) preview.textContent = `Incl. GST: ${formatCurrency(gross)} / unit`;
}

function calculateRowTotal(id) {
    syncSalesPrice(id);


    const qty =
        parseFloat(
            document.getElementById(
                `qty-${id}`
            ).value
        ) || 0;


    const price =
        parseFloat(
            document.getElementById(
                `price-${id}`
            ).value
        ) || 0;


    const gstPercentage =
        parseFloat(
            document.getElementById(
                `gst-${id}`
            ).value
        ) || 0;


    // --------------------------------------------
    // ITEM VALUE
    // --------------------------------------------

    const itemValue =
        qty * price;


    // --------------------------------------------
    // GST AMOUNT
    // --------------------------------------------

    const gstAmount =
        itemValue *
        gstPercentage /
        100;


    // --------------------------------------------
    // TOTAL = ITEM + GST
    // --------------------------------------------

    const total =
        itemValue +
        gstAmount;


    // --------------------------------------------
    // SHOW GST AMOUNT
    // --------------------------------------------

    const gstAmountCell =
        document.getElementById(
            `gst-amount-${id}`
        );


    if (gstAmountCell) {

        gstAmountCell.innerText =
            formatCurrency(
                gstAmount
            );

    }


    // --------------------------------------------
    // SHOW FINAL TOTAL
    // --------------------------------------------

    const totalCell =
        document.getElementById(
            `total-${id}`
        );


    totalCell.dataset.value =
        total;


    totalCell.innerText =
        formatCurrency(
            total
        );


    // --------------------------------------------
    // UPDATE GRAND TOTAL
    // --------------------------------------------

    calculateGrandTotal();

}

function calculateGrandTotal(){

    // --------------------------------------------
    // ITEM TOTAL
    // ITEMS + INDIVIDUAL GST
    // --------------------------------------------

    let itemTotal = 0;

    document
        .querySelectorAll(".row-total")
        .forEach(td => {

            itemTotal +=
                parseFloat(
                    td.dataset.value
                ) || 0;

        });


    // --------------------------------------------
    // TRANSPORTATION FEES
    // --------------------------------------------

    const transport =
        parseFloat(
            document.getElementById(
                "transportationCost"
            ).value
        ) || 0;


    // --------------------------------------------
    // ROUND OFF
    // CAN BE POSITIVE OR NEGATIVE
    // --------------------------------------------

    const roundOff =
        parseFloat(
            document.getElementById(
                "roundOff"
            ).value
        ) || 0;


    // --------------------------------------------
    // FINAL TOTAL
    // --------------------------------------------

    const grandTotal =
        itemTotal +
        transport +
        roundOff;


    // --------------------------------------------
    // DISPLAY ITEM SUBTOTAL
    // --------------------------------------------

    const itemSubtotalDisplay =
        document.getElementById(
            "itemSubtotalDisplay"
        );

    if(itemSubtotalDisplay){

        itemSubtotalDisplay.innerText =
            formatCurrency(
                itemTotal
            );

    }


    // --------------------------------------------
    // DISPLAY FINAL TOTAL
    // --------------------------------------------

    const totalDisplay =
        document.getElementById(
            "calculatedTotalDisplay"
        );


    if(totalDisplay){

        totalDisplay.dataset.value =
            grandTotal;

        totalDisplay.innerText =
            formatCurrency(
                grandTotal
            );

    }

}

// --- EXCEL BULK UPLOAD LOGIC ---
function downloadExcelTemplate() {
    try {
        if (typeof XLSX === 'undefined') throw new Error('Excel library is not loaded.');
        if (!materialsData.length) {
            showAlert('No materials found. Please add materials in Material Master first.', 'warning');
            return;
        }
        const headers = ['Department','Material Code','Material Name','Quantity','Unit',
            'Purchased Amount','Purchased GST %','Purchased GST Amount','Purchase Total','Sales Amount','Sales GST Type'];
        const rows = materialsData.map(mat => [mat.departments?.department_name || '', mat.material_code || '',
            mat.material_name || '', '', mat.unit || '', '', mat.gst_percentage ?? 18, '', '', '', 'INCLUDED']);
        const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
        const border = {style:'thin',color:{rgb:'D5DFE8'}};
        for (let r=0;r<=rows.length;r++) {
            for (let c=0;c<headers.length;c++) {
                const address = XLSX.utils.encode_cell({r,c});
                const cell = ws[address] ||= {t:'s',v:''};
                const editable = [3,5,6,9,10].includes(c);
                cell.s = {
                    font:{name:'Calibri',sz:11,bold:r===0,color:{rgb:r===0?'FFFFFF':'243746'}},
                    fill:{fgColor:{rgb:r===0?'143D52':editable?'FFF3CD':r%2?'F0F5F9':'FFFFFF'}},
                    alignment:{vertical:'center',horizontal:c>=3?'center':'left',wrapText:r===0},
                    border:{top:border,bottom:border,left:border,right:border}
                };
                if (r>0 && [5,7,8,9].includes(c)) cell.z='#,##0.00';
                if (r>0 && c===6) cell.z='0.##"%"';
            }
            if (r>0) {
                const line=r+1;
                ws[`H${line}`]={...ws[`H${line}`],t:'n',f:`IF(AND(ISNUMBER(D${line}),ISNUMBER(F${line})),ROUND(D${line}*F${line}*G${line}/100,2),"")`};
                ws[`I${line}`]={...ws[`I${line}`],t:'n',f:`IF(AND(ISNUMBER(D${line}),ISNUMBER(F${line})),ROUND(D${line}*F${line}+H${line},2),"")`};
            }
        }
        ws['!cols']=[24,20,38,12,12,22,20,23,23,22,22].map(wch=>({wch}));
        ws['!rows']=[{hpt:34},...rows.map(()=>({hpt:22}))];
        ws['!autofilter']={ref:`A1:K${rows.length+1}`};
        const guide = XLSX.utils.aoa_to_sheet([
            ['STOCK ENTRY — HOW TO USE',''],
            ['1. Select materials','Use the Department/Material filters; fill only the rows being purchased. Unfilled catalogue rows are ignored.'],
            ['2. Yellow input columns','Enter Quantity and Purchased Amount per unit BEFORE GST. Check Purchased GST %.'],
            ['3. Purchase calculations','Purchased GST Amount and Purchase Total are calculated for reference. The app recalculates them during upload.'],
            ['4. Sales pricing','Sales Amount is per unit. Leave blank to match the purchase total including GST automatically.'],
            ['5. Sales GST Type','Use INCLUDED (default) or EXCLUDED. Exclusive sales use the Purchased GST % rate.'],
            ['6. Upload','Save as .xlsx. Upload the Stock_Entry sheet and review all rows and invoice totals before saving.'],
            ['Existing templates','Old Unit Price, GST % and Sales Price headings are still accepted.'],
            ['Reference columns','Department, Material Code, Material Name and Unit identify the material. Material Code is used for matching.']
        ]);
        guide['!cols']=[{wch:26},{wch:115}];
        guide['!rows']=[{hpt:32},...Array(8).fill({hpt:34})];
        for (const address of Object.keys(guide).filter(key=>!key.startsWith('!'))) {
            guide[address].s={font:{name:'Calibri',sz:11,bold:address.endsWith('1')},alignment:{vertical:'center',wrapText:true}};
        }
        const wb=XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb,ws,'Stock_Entry');
        XLSX.utils.book_append_sheet(wb,guide,'Instructions');
        XLSX.writeFile(wb,'RVRG_Stock_Entry_Template.xlsx');
    } catch(err) {
        console.error('Excel Template Error:',err);
        showAlert('Failed to download template: '+err.message,'error');
    }
}

//====================================================
// PROCESS STOCK ENTRY EXCEL
//====================================================

function processExcelUpload() {

    const fileInput =
        document.getElementById("excelUpload");

    const file =
        fileInput.files[0];


    if (!file) {

        showAlert(
            "Please select an Excel file first.",
            "warning"
        );

        return;
    }


    if (typeof XLSX === "undefined") {

        showAlert(
            "SheetJS library is not loaded.",
            "error"
        );

        return;
    }


    const reader =
        new FileReader();


    reader.onload = function (e) {

        try {

            const workbook =
                XLSX.read(
                    e.target.result,
                    { type: "binary" }
                );


            const sheetName = workbook.Sheets.Stock_Entry ? 'Stock_Entry' : workbook.SheetNames[0];


            const sheet =
                workbook.Sheets[sheetName];


            const excelRows =
                XLSX.utils.sheet_to_json(
                    sheet,
                    {
                        defval: ""
                    }
                );


            if (!excelRows.length) {

                showAlert(
                    "The uploaded Excel sheet is empty.",
                    "warning"
                );

                return;
            }


            // Clear existing rows

            document.getElementById(
                "stockEntryItems"
            ).innerHTML = "";

            rowCount = 0;


            let importedCount = 0;

            const errors = [];


            excelRows.forEach((row, index) => {

                const excelLine =
                    index + 2;


                const materialCode =
                    String(
                        row["Material Code"] || ""
                    ).trim();


                const materialName =
                    String(
                        row["Material Name"] || ""
                    ).trim();


                const quantity = Number(row['Quantity']);


                const purchaseInput = row['Purchased Amount'] ?? row['Unit Price'];
                const salesInput = row['Sales Amount'] ?? row['Sales Price'];
                const gstInput = row['Purchased GST %'] ?? row['GST %'];
                const unitPrice = Number(purchaseInput);
                // The template is a material catalogue: untouched rows are not
                // failed purchases, even though their reference columns are filled.
                const entered = value => value != null && String(value).trim() !== '';
                if (![row['Quantity'],purchaseInput,salesInput].some(entered)) return;


                // Material Code required

                if (!materialCode) {

                    errors.push(
                        `Excel row ${excelLine}: Material Code is required.`
                    );

                    return;
                }


                // Find material by CODE

                const material =
                    materialsData.find(
                        mat =>
                            String(
                                mat.material_code || ""
                            ).trim().toUpperCase()
                            ===
                            materialCode.toUpperCase()
                    );


                if (!material) {

                    errors.push(
                        `Excel row ${excelLine}: Material Code "${materialCode}" not found in Material Master.`
                    );

                    return;
                }


                // Quantity validation

                if (
                    !Number.isFinite(quantity) ||
                    quantity <= 0
                ) {

                    errors.push(
                        `Excel row ${excelLine}: Quantity must be greater than zero.`
                    );

                    return;
                }


                // Unit Price validation

                if (
                    !Number.isFinite(unitPrice) ||
                    unitPrice <= 0
                ) {

                    errors.push(
                        `Excel row ${excelLine}: Unit Price must be greater than zero.`
                    );

                    return;
                }


                const importedSales = salesInput;
                const importedGst = gstInput;
                const importedSalesGstType = String(row["Sales GST Type"] || 'INCLUDED').trim().toUpperCase();
                if (!['INCLUDED','EXCLUDED'].includes(importedSalesGstType)) {
                    errors.push(`Excel row ${excelLine}: Sales GST Type must be INCLUDED or EXCLUDED.`);
                    return;
                }
                if (importedSales != null && importedSales !== '' && (!Number.isFinite(Number(importedSales)) || Number(importedSales) <= 0)) {
                    errors.push(`Excel row ${excelLine}: Sales Price must be greater than zero.`);
                    return;
                }
                if (importedGst != null && importedGst !== '' && (!Number.isFinite(Number(importedGst)) || Number(importedGst) < 0 || Number(importedGst) > 100)) {
                    errors.push(`Excel row ${excelLine}: GST % must be between 0 and 100.`);
                    return;
                }
                // Check duplicate material

                const alreadyAdded =
                    Array.from(
                        document.querySelectorAll(
                            ".item-select"
                        )
                    ).some(
                        select =>
                            String(select.value)
                            ===
                            String(material.id)
                    );


                if (alreadyAdded) {

                    errors.push(
                        `Excel row ${excelLine}: Material "${materialCode}" is duplicated.`
                    );

                    return;
                }


                // Add row

                addRow({

                    Material_ID: material.id,

                    Quantity: quantity,

                    Unit_Price: unitPrice,
                    Sales_Price: salesInput,
                    Sales_GST_Type: importedSalesGstType,
                    GST_Percentage: gstInput

                });


                importedCount++;

            });


            if (importedCount === 0) {

                showAlert(
                    errors.length
                        ? errors.join("\n")
                        : "No valid material rows found.",
                    "error"
                );

                return;
            }


            calculateGrandTotal();


            fileInput.value = "";


            if (errors.length) {

                showAlert(
                    `${importedCount} item(s) imported. Some rows were skipped:\n\n${errors.join("\n")}`,
                    "warning"
                );

            } else {

                showAlert(
                    `${importedCount} item(s) imported successfully. Please review before saving.`,
                    "success"
                );

            }


        } catch (err) {

            console.error(
                "Excel Import Error:",
                err
            );

            showAlert(
                "Failed to parse the Excel file. Please use the provided template.",
                "error"
            );

        }

    };


    reader.readAsBinaryString(file);

}

// --- CASH BILL / VENDOR INVOICE ---
function updateInvoiceRequirement() {
    const cashBill = document.getElementById('isCashBill').checked;
    const invoice = document.getElementById('invoiceNo');
    invoice.required = !cashBill;
    invoice.disabled = cashBill;
    invoice.placeholder = cashBill ? 'Generated when saved' : 'e.g. INV-2026-001';
    document.getElementById('invoiceNoLabel').textContent =
        cashBill ? 'Bill Reference (automatic)' : 'Invoice Number *';
}

// --- MODAL & VERIFICATION ---
function openConfirmationModal(e) {
    e.preventDefault(); 
    
    const cashBill = document.getElementById('isCashBill').checked;
    const invoiceNo = document.getElementById('invoiceNo').value.trim();
    if (!cashBill && !invoiceNo) {
        showAlert('Please enter the vendor invoice number or select Cash bill.', 'warning');
        return;
    }
    const billedAmount = parseFloat(document.getElementById('billedAmount').value) || 0;
    if (billedAmount <= 0) {
    showAlert("Please enter the billed invoice amount.", "warning");
    return;
}
    const calculatedTotal = parseFloat(document.getElementById('calculatedTotalDisplay').dataset.value) || 0;
    const itemCount = document.querySelectorAll('.item-select').length;

    if (itemCount === 0) {
        showAlert("Please add at least one material item.", "warning");
        return;
    }

    document.getElementById('modalInvoiceNo').innerText = cashBill
        ? 'Cash bill — reference generated when saved' : invoiceNo;
    document.getElementById('modalItemCount').innerText = itemCount;
    document.getElementById('modalBilledAmount').innerText = formatCurrency(billedAmount);
    document.getElementById('modalCalculatedTotal').innerText = formatCurrency(calculatedTotal);
    const salesTotal = [...document.querySelectorAll('#stockEntryItems tr')].reduce((sum, row) => {
        const id = row.id.split('-')[1];
        const sales = document.getElementById(`sales-${id}`).value;
        const gst = Number(document.getElementById(`gst-${id}`).value);
        const type = salesGstType(id);
        const base = sales === '' ? defaultSalesPrice(Number(document.getElementById(`price-${id}`).value), gst, type) : Number(sales);
        const grossUnit = window.RvrgSales.gross(base, type, gst);
        return sum + grossUnit * Number(document.getElementById(`qty-${id}`).value);
    }, 0);
    document.getElementById('modalSalesTotal').textContent = formatCurrency(salesTotal);
    
    const warningMsg = document.getElementById('mismatchWarning');
   const differenceInPaise =
    Math.round(
        (billedAmount - calculatedTotal) * 100
    );

if (differenceInPaise !== 0) {
        warningMsg.classList.remove('d-none');
        document.getElementById('modalCalculatedTotal').classList.replace('text-primary', 'text-danger');
    } else {
        warningMsg.classList.add('d-none');
        document.getElementById('modalCalculatedTotal').classList.replace('text-danger', 'text-primary');
    }
    confirmModalInstance.show();
}

// --- SAVE STOCK ENTRY ---
async function saveStockEntry() {
    const btnConfirm = document.getElementById('btnConfirmSave');
    if (btnConfirm.disabled) return;
    btnConfirm.disabled = true;
    btnConfirm.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Saving...';

    const user = getCurrentUser();

const vendorName =
    document
        .getElementById("vendorName")
        .value
        .trim();

const vendorNumber =
    document
        .getElementById("vendorNumber")
        .value
        .trim();

const cashBill = document.getElementById('isCashBill').checked;
let invoiceNo =
    document
        .getElementById("invoiceNo")
        .value
        .trim();

const invoiceDate =
    document
        .getElementById("invoiceDate")
        .value;
    const transportCost = parseFloat(document.getElementById('transportationCost').value) || 0;
    const roundOff =
    parseFloat(
        document.getElementById(
            'roundOff'
        ).value
    ) || 0;
    const totalAmount = parseFloat(document.getElementById('billedAmount').value) || 0;

    let savedEntryId = null;
    try {
        if (!cashBill && !invoiceNo) {
            throw new Error("Please enter the vendor invoice number or select Cash bill.");
        }
        // A unique temporary reference satisfies existing invoice constraints
        // until the header ID is available for the final system bill reference.
        if (cashBill) invoiceNo = `CASH-PENDING-${crypto.randomUUID()}`;

        // Validate and prepare all items before creating the invoice.
        const selectedMaterials = new Set();
        const detailsArray = [];
        const ledgerArray = [];
        const rows = document.querySelectorAll('#stockEntryItems tr');
        
        if (!rows.length) throw new Error("Please add at least one material item.");

        rows.forEach(row => {
            const rowId = row.id.split('-')[1];
            const materialId = document.getElementById(`material-${rowId}`).value;
            if (!materialId) {
    throw new Error("Please select a material.");
}

if (!Number.isSafeInteger(Number(materialId)) || Number(materialId) <= 0) {
    throw new Error("Please select a valid material.");
}

if (selectedMaterials.has(materialId)) {
    throw new Error("Duplicate materials are not allowed in one invoice.");
}

selectedMaterials.add(materialId);
const qty =
    Number(document.getElementById(`qty-${rowId}`).value);

const price =
    Number(document.getElementById(`price-${rowId}`).value);

const salesInput = document.getElementById(`sales-${rowId}`);
const salesType = salesGstType(rowId);
if (!['INCLUDED','EXCLUDED'].includes(salesType)) throw new Error('Please select a valid sales GST type.');
const salesPrice = salesInput.value === ''
    ? defaultSalesPrice(price, Number(document.getElementById(`gst-${rowId}`).value), salesType)
    : Number(salesInput.value);
if (!Number.isFinite(salesPrice) || salesPrice <= 0) {
    throw new Error("Sales price must be greater than zero.");
}
const gstPercentage =
    Number(document.getElementById(`gst-${rowId}`).value);

if (!Number.isFinite(gstPercentage) || gstPercentage < 0 || gstPercentage > 100) {
    throw new Error("GST must be a number between 0 and 100.");
}

if (!Number.isFinite(salesPrice * (1 + gstPercentage / 100) * qty)) {
    throw new Error("Sales amount is too large. Please check the sales price.");
}
if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error("Quantity must be greater than zero.");
}

if (!Number.isFinite(price) || price <= 0) {
    throw new Error("Unit Price must be greater than zero.");
}

const basicAmount =
    qty * price;


// --------------------------------------------
// GST CALCULATION
// --------------------------------------------

const gstAmount =
    basicAmount *
    gstPercentage /
    100;


// --------------------------------------------
// FINAL LINE TOTAL
// BASIC + GST
// --------------------------------------------

const lineTotal =
    basicAmount +
    gstAmount;

if (!Number.isFinite(lineTotal)) {
    throw new Error("Item amount is too large. Please check quantity and price.");
}

detailsArray.push({
    material_id: Number(materialId),
    quantity: qty,
    purchase_price: price,
    sales_price: salesPrice,
    sales_gst_type: salesType,
    gst_type: "EXCLUDED",
    gst_percentage: gstPercentage,
    line_total: Number(
        lineTotal.toFixed(2)
    )
});

    ledgerArray.push({
    material_id: Number(materialId),

    transaction_type: "STOCK_IN",

    quantity: qty,

    reference_no: invoiceNo,

    request_id: null,

    remarks: `Invoice ${invoiceNo}`,

    created_by: user.id,

    transaction_date: new Date().toISOString()
});
            
        });


        // Check the migration before creating any part of the invoice.
        await window.RvrgSales.requireInstalled(supabase);

        // Generate Stock Entry Number

const currentYear = new Date().getFullYear();

        // Step 1: Insert Header
        const { data: headerData, error: headerError } = await supabase
            .from('stock_entry_header')
            .insert([{

    stock_entry_no: "",

    invoice_no: invoiceNo,

    invoice_date: invoiceDate,

supplier_name:
    vendorName,

supplier_number:
    vendorNumber,

transport_cost:
    transportCost,

round_off:
    roundOff,

remarks: cashBill ? "Cash bill - no vendor invoice number" : "",

    created_by: user.id

}])
            .select();

        if (headerError) throw headerError;
        const entryId = headerData?.[0]?.id;
        if (!entryId) throw new Error("Stock entry header was not confirmed.");
        savedEntryId = entryId;
        const stockEntryNo =
    `STE-${currentYear}-${String(entryId).padStart(6, "0")}`;

if (cashBill) {
    invoiceNo = `CASH-${stockEntryNo}`;
    ledgerArray.forEach(item => {
        item.reference_no = invoiceNo;
        item.remarks = `Cash bill ${invoiceNo}`;
    });
}

const { error: updateNoError } = await supabase
    .from("stock_entry_header")
    .update({
        stock_entry_no: stockEntryNo,
        ...(cashBill ? { invoice_no: invoiceNo } : {})
    })
    .eq("id", entryId);

if (updateNoError)
    throw updateNoError;

        const { data: savedDetails, error: detailsError } = await supabase
            .from('stock_entry_details')
            .insert(detailsArray.map(item => ({ ...item, stock_entry_id: entryId })))
            .select("material_id, quantity, purchase_price, sales_price, sales_gst_type, gst_percentage, line_total");
        if (detailsError) throw detailsError;

        // Confirm the database returned the actual invoice amounts, rather than
        // reporting success when a trigger or policy has removed/changed them.
        if (!savedDetails || savedDetails.length !== detailsArray.length ||
            !detailsArray.every(item => savedDetails.some(saved =>
                String(saved.material_id) === String(item.material_id) &&
                Number(saved.quantity) === item.quantity &&
                Number(saved.purchase_price) === item.purchase_price &&
                saved.sales_price != null && Number(saved.sales_price) === item.sales_price &&
                saved.sales_gst_type === item.sales_gst_type &&
                Number(saved.gst_percentage) === item.gst_percentage &&
                Number(saved.line_total) === item.line_total))) {
            throw new Error("Saved item prices or totals could not be confirmed. Check Stock Entry Details.");
        }

        const { error: ledgerError } = await supabase.from('stock_ledger').insert(ledgerArray);
        if (ledgerError) throw ledgerError;

        try {
            window.localStorage.setItem('RVRG_LAST_STOCK_ENTRY', String(entryId));
        } catch {
            // Vendor Database also refreshes on focus and periodically.
        }

        // Keep the Material Master cost (and the current_stock view) in sync
        // only after the invoice details and stock movement have been saved.
        const costFailures = [];
        for (const item of detailsArray) {
            try {
                const { data, error } = await supabase.from("materials")
                    .update({
                        unit_cost: item.purchase_price,
                        gst_type: item.gst_type,
                        gst_percentage: item.gst_percentage
                    })
                    .eq("id", item.material_id)
                    .select("id");
                if (error) throw error;
                if (!data?.some(material => String(material.id) === String(item.material_id))) {
                    throw new Error("Material cost update was not confirmed.");
                }
                const material = materialsData.find(material =>
                    String(material.id) === String(item.material_id));
                if (material) material.unit_cost = item.purchase_price;
            } catch (error) {
                console.error("Material cost update failed:", error);
                costFailures.push(item.material_id);
            }
        }

        confirmModalInstance.hide();
       showAlert(
`Stock Entry Saved Successfully

RVRG Ref No : ${stockEntryNo}

${cashBill ? "Cash Bill Reference" : "Vendor Invoice"} : ${invoiceNo}`,
"success");

        if (costFailures.length) {
            showAlert(
                `Stock entry ${stockEntryNo} was saved, but Material Master costs ` +
                `could not be updated for material IDs: ${costFailures.join(", ")}. ` +
                "Do not re-enter this invoice. Check update permissions or correct these costs in Material Master.",
                "warning"
            );
        }

        document.getElementById('stockEntryForm').reset();
        updateInvoiceRequirement();
        document.getElementById('invoiceDate').value =
        new Date().toISOString().split('T')[0];
        document.getElementById('stockEntryItems').innerHTML = '';
        document.getElementById('calculatedTotalDisplay').innerText = '₹ 0.00';
        document.getElementById('calculatedTotalDisplay').dataset.value = '0';
        rowCount = 0;
        addRow(); 

    } catch (error) {
        console.error("Save Error:", error.message);
        showAlert(
            error.message + (savedEntryId
                ? ` Stock entry ID ${savedEntryId} may be partially saved. Do not re-enter this invoice until its details and stock movement have been checked.`
                : ""),
            "error"
        );
    } finally {
        btnConfirm.disabled = false;
        btnConfirm.innerHTML = 'Confirm & Save';
    }
}
