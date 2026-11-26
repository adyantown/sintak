const PDFDocument = require('pdfkit');
const path = require('path');

const PAGE_MARGIN = 26;
const NUMBER_COLUMN_WIDTH = 24;
const FIRST_COLUMN_WIDTH = 194;
const EMPLOYEE_ROW_HEIGHT = 30;
const FOOTER_HEIGHT = 18;
const SIGNATURE_GAP = 14;
const SIGNATURE_BLOCK_HEIGHT = 112;
const SUMMARY_HEADER_HEIGHT = 140;
const SUMMARY_SECTION_HEIGHT = 20;
const SUMMARY_LINE_GAP = 4;
const MONTH_NAMES = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
const ABSENCE_CATEGORIES = [
    { status: 'Cuti', title: 'CUTI' },
    { status: 'Sakit', title: 'SAKIT' },
    { status: 'Izin', title: 'IZIN' },
    { status: 'Tidak Melakukan Absensi', title: 'ALPA / TIDAK MELAKUKAN ABSENSI' },
    { status: 'Tidak Cek Out', title: 'TIDAK MELAKUKAN CHECK-OUT' },
    { status: 'Dinas Luar (DL)', title: 'DINAS LUAR (DL)' },
    { status: 'Tidak Cek Masuk', title: 'TIDAK MELAKUKAN CHECK-IN' },
];

function getAttendanceMarks(record) {
    if (record.isHoliday) {
        return { checkIn: 'LIBUR', checkOut: 'LIBUR' };
    }

    if (record.status === 'Libur (Akhir Pekan)') {
        return { checkIn: '-', checkOut: '-' };
    }

    if (record.status === 'Cuti') {
        return { checkIn: record.status.toUpperCase(), checkOut: 'CUTI' };
    }
    if (record.status === 'Sakit') {
        return { checkIn: record.status.toUpperCase(), checkOut: 'SAKIT' };
    }
    if (record.status === 'Izin') {
        return { checkIn: record.status.toUpperCase(), checkOut: 'IZIN' };
    }

    if (record.status === 'Tidak Melakukan Absensi') {
        return { checkIn: 'ALPA', checkOut: 'ALPA' };
    }

    const hasCheckIn = record.jamMasuk && record.jamMasuk !== '-';
    const hasCheckOut = record.jamPulang && record.jamPulang !== '-';
    const getCode = (code, time) => (code && code !== '-' ? code.toUpperCase() : time.slice(0, 5));

    if (!hasCheckIn && !hasCheckOut) {
        return { checkIn: record.status === 'Dinas Luar (DL)' ? 'DL' : '-', checkOut: '-' };
    }

    return {
        checkIn: hasCheckIn ? getCode(record.kodeMasuk, record.jamMasuk) : 'TCM',
        checkOut: hasCheckOut ? getCode(record.kodePulang, record.jamPulang) : 'TCO',
    };
}

function validateAttendanceReport(report) {
    if (!report || typeof report !== 'object') {
        throw new Error('Data rekap absensi tidak valid.');
    }
    if (typeof report.month !== 'string' || !MONTH_NAMES.includes(report.month.trim().toUpperCase())) {
        throw new Error('Bulan rekap absensi tidak valid.');
    }
    if (!Number.isInteger(report.year) || report.year < 2000 || report.year > 2100) {
        throw new Error('Tahun rekap absensi tidak valid.');
    }
    if (!Array.isArray(report.employees) || report.employees.length === 0 || report.employees.length > 100) {
        throw new Error('Data rekap harus berisi 1 sampai 100 pegawai.');
    }
    const expectedMonth = String(MONTH_NAMES.indexOf(report.month.trim().toUpperCase()) + 1).padStart(2, '0');
    const daysInMonth = new Date(Date.UTC(report.year, Number(expectedMonth), 0)).getUTCDate();

    for (const employee of report.employees) {
        if (!employee || typeof employee.name !== 'string' || employee.name.length > 200) {
            throw new Error('Nama pegawai pada data rekap tidak valid.');
        }
        if (typeof employee.nip !== 'string' || employee.nip.length > 40) {
            throw new Error('NIP pegawai pada data rekap tidak valid.');
        }
        if (!Array.isArray(employee.records) || employee.records.length > 31) {
            throw new Error('Data tanggal absensi pegawai tidak valid.');
        }
        for (const record of employee.records) {
            if (!record || !/^\d{2}-\d{2}-\d{4}$/.test(record.tanggal || '') || record.tanggal.slice(3, 5) !== expectedMonth || record.tanggal.slice(6) !== String(report.year) || Number(record.tanggal.slice(0, 2)) > daysInMonth) {
                throw new Error('Tanggal pada data rekap tidak valid.');
            }
        }
    }
}

function drawPageHeader(doc, report, pageNumber, totalPages) {
    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - PAGE_MARGIN * 2;
    const logoPath = path.join(__dirname, 'public', 'kpu_logo.png');
    let y = PAGE_MARGIN;

    doc.image(logoPath, PAGE_MARGIN, y, { fit: [58, 58] });
    doc.font('Helvetica-Bold')
        .fontSize(12)
        .fillColor('#111111')
        .text('KOMISI PEMILIHAN UMUM', PAGE_MARGIN, y + 2, {
            width: contentWidth,
            align: 'center',
        });
    doc.font('Helvetica-Bold')
        .fontSize(12)
        .text('KABUPATEN TULANG BAWANG BARAT', PAGE_MARGIN, y + 18, {
            width: contentWidth,
            align: 'center',
        });
    doc.font('Helvetica')
        .fontSize(8.5)
        .text('Jalan Kh. Ahmad Dahlan Candra Mukti Kec. Tulang Bawang Tengah', PAGE_MARGIN, y + 36, {
            width: contentWidth,
            align: 'center',
        });
    doc.text('Kabupaten Tulang Bawang Barat', PAGE_MARGIN, y + 47, {
        width: contentWidth,
        align: 'center',
    });
    doc.font('Helvetica')
        .fontSize(7.5)
        .text('Telp: -    Email: kab_tulang bawang barat@kpu.go.id', PAGE_MARGIN, y + 57, {
            width: contentWidth,
            align: 'center',
        });

    y += 71;
    doc.lineWidth(3)
        .moveTo(PAGE_MARGIN, y)
        .lineTo(pageWidth - PAGE_MARGIN, y)
        .stroke('#111111');

    y += 15;

    if (pageNumber === 1) {
        doc.font('Helvetica-Bold').fontSize(11).text('REKAPITULASI KEHADIRAN PEGAWAI', PAGE_MARGIN, y, {
            width: contentWidth,
            align: 'center',
        });
        y += 15;
        doc.font('Helvetica-Bold').fontSize(9).text(`BULAN ${report.month.toUpperCase()} TAHUN ${report.year}`, PAGE_MARGIN, y, {
            width: contentWidth,
            align: 'center',
        });
        y += 15;
        doc.font('Helvetica').fontSize(7).fillColor('#333333').text('Atas: Check-in  |  Bawah: Check-out  |  TCO: Tidak Check-out  |  ALPA: Tidak melakukan absensi  |  DL: Dinas Luar ', PAGE_MARGIN, y, {
            width: contentWidth,
            align: 'center',
        });
        y += 17;
        if (report.holidayNotes?.length) {
            const holidayNotes = report.holidayNotes.map(({ date, name }) => `${date}: ${name}`).join('  |  ');
            doc.font('Helvetica').fontSize(7).fillColor('#333333').text(`Hari libur: ${holidayNotes}`, PAGE_MARGIN, y, {
                width: contentWidth,
                align: 'center',
                lineBreak: false,
            });
            y += 10;
        }
    } else {
        doc.font('Helvetica-Bold').fontSize(9).text(`REKAPITULASI KEHADIRAN — ${report.month.toUpperCase()} ${report.year} (LANJUTAN)`, PAGE_MARGIN, y, {
            width: contentWidth,
            align: 'center',
        });
        y += 23;
    }

    return y;
}

function drawPageFooter(doc, pageNumber, totalPages) {
    const contentWidth = doc.page.width - PAGE_MARGIN * 2;
    doc.font('Helvetica')
        .fontSize(7)
        .fillColor('#333333')
        .text(`Halaman ${pageNumber} dari ${totalPages}`, PAGE_MARGIN, doc.page.height - PAGE_MARGIN - 20, {
            width: contentWidth,
            align: 'right',
            lineBreak: false,
        });
}

function drawSignature(doc, y, date) {
    const width = 260;
    const x = doc.page.width - PAGE_MARGIN - width;
    const leftX = PAGE_MARGIN;
    const month = MONTH_NAMES[date.getMonth()];
    const formattedMonth = `${month[0]}${month.slice(1).toLowerCase()}`;

    doc.font('Helvetica').fontSize(8).fillColor('#111111')
        .text('Mengetahui,', leftX, y + 14, {
            width,
            align: 'center',
            lineBreak: false,
        });
    doc.text('Plt. Sekretaris Komisi Pemilihan Umum', leftX, y + 26, {
        width,
        align: 'center',
        lineBreak: false,
    });
    doc.text('Kabupaten Tulang Bawang Barat', leftX, y + 38, {
        width,
        align: 'center',
        lineBreak: false,
    });
    doc.font('Helvetica-Bold').fontSize(8)
        .text('Wahyu Ari Bowo', leftX, y + 87, {
            width,
            align: 'center',
            lineBreak: false,
        });
    doc.font('Helvetica').fontSize(8)
        .text('NIP. 19861130 201012 1 001', leftX, y + 99, {
            width,
            align: 'center',
            lineBreak: false,
        });

    doc.font('Helvetica').fontSize(8).fillColor('#111111').text(`Candra Mukti, ${date.getDate()} ${formattedMonth} ${date.getFullYear()}`, x, y, {
        width,
        align: 'center',
        lineBreak: false,
    });
    doc.font('Helvetica')
        .fontSize(8)
        .text('Plt. Sekretaris Komisi Pemilihan Umum', x, y + 14, {
            width,
            align: 'center',
            lineBreak: false,
        });
    doc.text('Kabupaten Tulang Bawang Barat', x, y + 26, {
        width,
        align: 'center',
        lineBreak: false,
    });
    doc.text('Selaku Penyelenggara SPIP', x, y + 38, {
        width,
        align: 'center',
        lineBreak: false,
    });
    doc.font('Helvetica-Bold')
        .fontSize(8)
        .text('Wahyu Ari Bowo', x, y + 87, {
            width,
            align: 'center',
            lineBreak: false,
        });
    doc.font('Helvetica')
        .fontSize(8)
        .text('NIP. 19861130 201012 1 001', x, y + 99, {
            width,
            align: 'center',
            lineBreak: false,
        });
}

function drawTableHeader(doc, report, y, dayCount) {
    const tableX = PAGE_MARGIN;
    const tableWidth = doc.page.width - PAGE_MARGIN * 2;
    const dayWidth = (tableWidth - FIRST_COLUMN_WIDTH) / dayCount;
    const headerHeight = 20;

    doc.save();
    doc.rect(tableX, y, tableWidth, headerHeight).fill('#e9eef5');
    doc.restore();
    doc.rect(tableX, y, tableWidth, headerHeight).lineWidth(0.6).stroke('#333333');

    doc.font('Helvetica-Bold')
        .fontSize(7)
        .fillColor('#111111')
        .text('NO.', tableX, y + 7, {
            width: NUMBER_COLUMN_WIDTH,
            align: 'center',
            lineBreak: false,
        })
        .text('NAMA PEGAWAI', tableX + NUMBER_COLUMN_WIDTH + 4, y + 7, {
            width: FIRST_COLUMN_WIDTH - NUMBER_COLUMN_WIDTH - 8,
            align: 'left',
            lineBreak: false,
        });
    doc.font('Helvetica-Bold').fontSize(dayCount > 28 ? 6 : 7);

    for (let day = 1; day <= dayCount; day++) {
        const x = tableX + FIRST_COLUMN_WIDTH + (day - 1) * dayWidth;
        doc.moveTo(x, y)
            .lineTo(x, y + headerHeight)
            .lineWidth(0.3)
            .stroke('#777777');
        doc.text(String(day), x, y + 7, {
            width: dayWidth,
            align: 'center',
            lineBreak: false,
        });
    }

    doc.moveTo(tableX + NUMBER_COLUMN_WIDTH, y)
        .lineTo(tableX + NUMBER_COLUMN_WIDTH, y + headerHeight)
        .lineWidth(0.3)
        .stroke('#777777');

    const firstDayDivider = tableX + FIRST_COLUMN_WIDTH;
    doc.moveTo(firstDayDivider, y)
        .lineTo(firstDayDivider, y + headerHeight)
        .lineWidth(0.7)
        .stroke('#333333');
    return { tableX, tableWidth, dayWidth, nextY: y + headerHeight };
}

function drawEmployeeRow(doc, employee, recordsByDay, geometry, y, dayCount, employeeNumber) {
    const { tableX, tableWidth, dayWidth } = geometry;
    const rowHeight = EMPLOYEE_ROW_HEIGHT;
    const halfHeight = rowHeight / 2;

    doc.rect(tableX, y, tableWidth, rowHeight).lineWidth(0.45).stroke('#666666');
    doc.moveTo(tableX + NUMBER_COLUMN_WIDTH, y + halfHeight)
        .lineTo(tableX + tableWidth, y + halfHeight)
        .lineWidth(0.3)
        .stroke('#999999');
    doc.moveTo(tableX + FIRST_COLUMN_WIDTH, y)
        .lineTo(tableX + FIRST_COLUMN_WIDTH, y + rowHeight)
        .lineWidth(0.7)
        .stroke('#666666');
    doc.moveTo(tableX + NUMBER_COLUMN_WIDTH, y)
        .lineTo(tableX + NUMBER_COLUMN_WIDTH, y + rowHeight)
        .lineWidth(0.3)
        .stroke('#aaaaaa');

    doc.font('Helvetica')
        .fontSize(7.5)
        .fillColor('#111111')
        .text(String(employeeNumber), tableX + 2, y + 11, {
            width: NUMBER_COLUMN_WIDTH - 4,
            align: 'center',
            lineBreak: false,
        });

    doc.font('Helvetica-Bold')
        .fontSize(7.5)
        .fillColor('#111111')
        .text(employee.name, tableX + NUMBER_COLUMN_WIDTH + 4, y + 8, {
            width: FIRST_COLUMN_WIDTH - NUMBER_COLUMN_WIDTH - 8,
            height: 10,
            ellipsis: true,
            lineBreak: false,
        });
    doc.font('Helvetica')
        .fontSize(6)
        .fillColor('#555555')
        .text(`NIP: ${employee.nip}`, tableX + NUMBER_COLUMN_WIDTH + 4, y + 21, {
            width: FIRST_COLUMN_WIDTH - NUMBER_COLUMN_WIDTH - 8,
            height: 8,
            ellipsis: true,
            lineBreak: false,
        });

    for (let day = 1; day <= dayCount; day++) {
        const x = tableX + FIRST_COLUMN_WIDTH + (day - 1) * dayWidth;
        const record = recordsByDay.get(day);
        const marks = record ? getAttendanceMarks(record) : { checkIn: '-', checkOut: '-' };
        const isWeekend = record?.isWeekend;

        if (isWeekend) {
            doc.save();
            doc.rect(x + 0.3, y + 0.3, dayWidth - 0.6, rowHeight - 0.6).fill('#f3f4f6');
            doc.restore();
        }

        doc.moveTo(x, y)
            .lineTo(x, y + rowHeight)
            .lineWidth(0.25)
            .stroke('#aaaaaa');
        doc.font('Helvetica')
            .fontSize(dayCount > 28 ? 5.3 : 6)
            .fillColor(getMarkColor(marks.checkIn))
            .text(marks.checkIn, x + 0.5, y + 3.5, {
                width: dayWidth - 1,
                align: 'center',
                lineBreak: false,
                ellipsis: true,
            });
        doc.font('Helvetica')
            .fontSize(dayCount > 28 ? 5.3 : 6)
            .fillColor(getMarkColor(marks.checkOut))
            .text(marks.checkOut, x + 0.5, y + halfHeight + 3.5, {
                width: dayWidth - 1,
                align: 'center',
                lineBreak: false,
                ellipsis: true,
            });
    }
}

function getMarkColor(mark) {
    if (mark === 'ALPA') return '#b91c1c';
    if (mark === 'WFH') return '#047857';
    if (mark === 'LIBUR') return '#ff0000';
    if (mark === 'TCO' || mark === 'TCM') return '#b45309';
    if (['SAKIT', 'CUTI', 'IZIN', 'DL'].includes(mark)) return '#6d28d9';
    return '#111827';
}

function formatDayList(days) {
    if (days.length < 2) return String(days[0] || '');
    if (days.length === 2) return `${days[0]} dan ${days[1]}`;
    return `${days.slice(0, -1).join(', ')}, dan ${days[days.length - 1]}`;
}

function buildAbsenceSummary(employees) {
    return ABSENCE_CATEGORIES.flatMap(({ status, title }) => {
        const entries = employees.flatMap((employee) => {
            const days = [...new Set(employee.records
                .filter((record) => {
                    if (record.isHoliday) return false;
                    if (status === 'Dinas Luar (DL)') {
                        return record.status === status
                            || record.kodeMasuk?.toUpperCase() === 'DL'
                            || record.kodePulang?.toUpperCase() === 'DL';
                    }
                    return record.status === status;
                })
                .map((record) => Number(record.tanggal.slice(0, 2))))]
                .sort((first, second) => first - second);
            return days.length > 0
                ? [{ name: employee.name.trim(), days, text: `${employee.name.trim()}: Tanggal ${formatDayList(days)}` }]
                : [];
        });

        return entries.length > 0 ? [{ title, entries }] : [];
    });
}

function measureSummaryEntry(doc, text, width) {
    return doc.font('Helvetica').fontSize(8).heightOfString(text, {
        width,
        lineGap: 2,
    }) + SUMMARY_LINE_GAP;
}

function paginateAbsenceSummary(doc, groups) {
    const contentWidth = doc.page.width - PAGE_MARGIN * 2;
    const textWidth = contentWidth - 24;
    const bottomY = doc.page.height - PAGE_MARGIN - FOOTER_HEIGHT - 8;
    const pages = [];
    let page;
    let y;

    const startPage = () => {
        page = { sections: [] };
        pages.push(page);
        y = PAGE_MARGIN + SUMMARY_HEADER_HEIGHT;
    };
    startPage();

    if (groups.length === 0) {
        page.message = 'Tidak ada ketidakhadiran atau absensi tidak lengkap yang tercatat pada periode ini.';
        return pages;
    }

    for (const group of groups) {
        const headingHeight = SUMMARY_SECTION_HEIGHT;
        const firstEntryHeight = measureSummaryEntry(doc, `- ${group.entries[0].text}`, textWidth);
        if (y + headingHeight + firstEntryHeight > bottomY) {
            startPage();
        }

        page.sections.push({ title: group.title, entries: [] });
        y += headingHeight;

        for (const entry of group.entries) {
            const text = `- ${entry.text}`;
            const entryHeight = measureSummaryEntry(doc, text, textWidth);
            if (y + entryHeight > bottomY) {
                startPage();
                page.sections.push({ title: group.title, continued: true, entries: [] });
                y += headingHeight;
            }
            page.sections[page.sections.length - 1].entries.push({ text, height: entryHeight });
            y += entryHeight;
        }
        y += 6;
    }

    return pages;
}

function drawAbsenceSummaryHeader(doc, report, pageNumber) {
    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - PAGE_MARGIN * 2;
    const logoPath = path.join(__dirname, 'public', 'kpu_logo.png');
    let y = PAGE_MARGIN;

    doc.image(logoPath, PAGE_MARGIN, y, { fit: [58, 58] });
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#111111')
        .text('KOMISI PEMILIHAN UMUM', PAGE_MARGIN, y + 2, {
            width: contentWidth,
            align: 'center',
        });
    doc.text('KABUPATEN TULANG BAWANG BARAT', PAGE_MARGIN, y + 18, {
        width: contentWidth,
        align: 'center',
    });
    doc.font('Helvetica').fontSize(8.5)
        .text('Jalan Kh. Ahmad Dahlan Candra Mukti Kec. Tulang Bawang Tengah', PAGE_MARGIN, y + 36, {
            width: contentWidth,
            align: 'center',
        });
    doc.text('Kabupaten Tulang Bawang Barat', PAGE_MARGIN, y + 47, {
        width: contentWidth,
        align: 'center',
    });
    doc.fontSize(7.5)
        .text('Telp: -    Email: kab_tulang bawang barat@kpu.go.id', PAGE_MARGIN, y + 57, {
            width: contentWidth,
            align: 'center',
        });

    y += 71;
    doc.lineWidth(3).moveTo(PAGE_MARGIN, y).lineTo(pageWidth - PAGE_MARGIN, y).stroke('#111111');
    y += 16;
    doc.font('Helvetica-Bold').fontSize(11)
        .text('RINGKASAN KETIDAKHADIRAN & ABSENSI TIDAK LENGKAP', PAGE_MARGIN, y, {
            width: contentWidth,
            align: 'center',
        });
    y += 16;
    doc.font('Helvetica-Bold').fontSize(9)
        .text(`BULAN ${report.month.toUpperCase()} TAHUN ${report.year}`, PAGE_MARGIN, y, {
            width: contentWidth,
            align: 'center',
        });
    y += 18;
    if (pageNumber > 1) {
        doc.font('Helvetica').fontSize(7).fillColor('#555555')
            .text(`Lanjutan ringkasan - halaman ${pageNumber}`, PAGE_MARGIN, y, {
                width: contentWidth,
                align: 'center',
            });
        y += 12;
    }
    return y;
}

function drawAbsenceSummaryPage(doc, report, page, pageNumber) {
    let y = drawAbsenceSummaryHeader(doc, report, pageNumber);
    const contentWidth = doc.page.width - PAGE_MARGIN * 2;

    if (page.message) {
        doc.font('Helvetica').fontSize(10).fillColor('#333333')
            .text(page.message, PAGE_MARGIN, y + 12, {
                width: contentWidth,
                align: 'center',
            });
        return;
    }

    for (const section of page.sections) {
        doc.save();
        doc.rect(PAGE_MARGIN, y, contentWidth, SUMMARY_SECTION_HEIGHT - 2).fill('#e9eef5');
        doc.restore();
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#111111')
            .text(`${section.title}${section.continued ? ' (LANJUTAN)' : ''}`, PAGE_MARGIN + 6, y + 5, {
                width: contentWidth - 12,
                lineBreak: false,
            });
        y += SUMMARY_SECTION_HEIGHT;

        for (const entry of section.entries) {
            doc.font('Helvetica').fontSize(8).fillColor('#222222')
                .text(entry.text, PAGE_MARGIN + 12, y, {
                    width: contentWidth - 24,
                    lineGap: 2,
                });
            y += entry.height;
        }
        y += 6;
    }
}

async function createAttendanceReport(report) {
    validateAttendanceReport(report);

    const month = report.month.trim().toUpperCase();
    const monthIndex = MONTH_NAMES.indexOf(month);
    const dayCount = new Date(Date.UTC(report.year, monthIndex + 1, 0)).getUTCDate();
    const employees = report.employees.map((employee) => ({
        name: employee.name.trim(),
        nip: employee.nip.trim(),
        recordsByDay: new Map(employee.records.map((record) => [Number(record.tanggal.slice(0, 2)), record])),
    }));
    const holidayNotes = [...new Map(report.employees.flatMap((employee) => employee.records.filter((record) => record.isHoliday && record.holidayName).map((record) => [record.tanggal, { date: record.tanggal, name: record.holidayName }]))).values()].sort((a, b) => Number(a.date.slice(0, 2)) - Number(b.date.slice(0, 2)));
    const absenceSummary = buildAbsenceSummary(report.employees);
    const availableHeight = 842 - PAGE_MARGIN * 2 - FOOTER_HEIGHT;
    const firstPageHeaderExtra = holidayNotes.length > 0 ? 10 : 0;
    const firstPageRows = Math.floor((availableHeight - 145 - 20 - firstPageHeaderExtra) / EMPLOYEE_ROW_HEIGHT);
    const followingPageRows = Math.floor((availableHeight - 108 - 20) / EMPLOYEE_ROW_HEIGHT);
    const lastFirstPageRows = Math.floor((availableHeight - 145 - 20 - firstPageHeaderExtra - SIGNATURE_GAP - SIGNATURE_BLOCK_HEIGHT) / EMPLOYEE_ROW_HEIGHT);
    const lastFollowingPageRows = Math.floor((availableHeight - 108 - 20 - SIGNATURE_GAP - SIGNATURE_BLOCK_HEIGHT) / EMPLOYEE_ROW_HEIGHT);
    const pageCapacities = [];

    for (let pageCount = 1; ; pageCount++) {
        const capacity = pageCount === 1 ? lastFirstPageRows : firstPageRows + (pageCount - 2) * followingPageRows + lastFollowingPageRows;
        if (employees.length <= capacity) {
            if (pageCount === 1) {
                pageCapacities.push(lastFirstPageRows);
            } else {
                pageCapacities.push(firstPageRows);
                for (let page = 1; page < pageCount - 1; page++) {
                    pageCapacities.push(followingPageRows);
                }
                pageCapacities.push(lastFollowingPageRows);
            }
            break;
        }
    }

    let remainingEmployees = employees.length;
    const pageRowCounts = pageCapacities.map((capacity, index) => {
        const pagesRemaining = pageCapacities.length - index;
        const futureCapacity = pageCapacities.slice(index + 1).reduce((total, rows) => total + rows, 0);
        const minimumRows = Math.max(1, remainingEmployees - futureCapacity);
        const balancedRows = Math.ceil(remainingEmployees / pagesRemaining);
        const rows = Math.min(capacity, Math.max(minimumRows, balancedRows));
        remainingEmployees -= rows;
        return rows;
    });
    const tablePageCount = pageRowCounts.length;
    const generatedAt = new Date();

    const doc = new PDFDocument({
        size: 'A3',
        layout: 'landscape',
        margins: { top: PAGE_MARGIN, right: PAGE_MARGIN, bottom: PAGE_MARGIN, left: PAGE_MARGIN },
        bufferPages: true,
        compress: true,
        info: {
            Title: `Rekapitulasi Kehadiran ${month} ${report.year}`,
            Author: 'KPU Kabupaten Tulang Bawang Barat',
            Subject: 'Rekapitulasi status check-in dan check-out pegawai',
        },
    });
    const summaryPages = paginateAbsenceSummary(doc, absenceSummary);
    const totalPages = tablePageCount + summaryPages.length;
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    const completed = new Promise((resolve, reject) => {
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);
    });

    let employeeIndex = 0;
    let pageNumber = 1;
    while (employeeIndex < employees.length) {
        if (pageNumber > 1) doc.addPage();
        const startY = drawPageHeader(doc, { month, year: report.year, holidayNotes }, pageNumber, totalPages);
        const geometry = drawTableHeader(doc, report, startY, dayCount);
        const endIndex = Math.min(employees.length, employeeIndex + pageRowCounts[pageNumber - 1]);

        while (employeeIndex < endIndex) {
            const employee = employees[employeeIndex];
            drawEmployeeRow(doc, employee, employee.recordsByDay, geometry, geometry.nextY, dayCount, employeeIndex + 1);
            geometry.nextY += EMPLOYEE_ROW_HEIGHT;
            employeeIndex++;
        }
        if (pageNumber === tablePageCount) {
            drawSignature(doc, geometry.nextY + SIGNATURE_GAP, generatedAt);
        }
        pageNumber++;
    }

    summaryPages.forEach((summaryPage, index) => {
        doc.addPage();
        const summaryPageNumber = index + 1;
        drawAbsenceSummaryPage(doc, { month, year: report.year }, summaryPage, summaryPageNumber);
    });

    for (let index = 0; index < totalPages; index++) {
        doc.switchToPage(index);
        drawPageFooter(doc, index + 1, totalPages);
    }

    doc.end();
    return completed;
}

module.exports = {
    buildAbsenceSummary,
    createAttendanceReport,
    getAttendanceMarks,
    validateAttendanceReport,
};
