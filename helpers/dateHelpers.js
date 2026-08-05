const { DateTime } = require("luxon");

function olderThanDays(date, days) {
    const oneDayInMs = 1000 * 60 * 60 * 24;
    return (new Date() - new Date(date)) > (oneDayInMs * days)
}

function monthDiff(d1, d2) {
    var months;
    months = (d2.getFullYear() - d1.getFullYear()) * 12;
    months -= d1.getMonth();
    months += d2.getMonth();
    return months <= 0 ? 0 : months;
}

const getWednesdaysThisMonth = () => Array(DateTime.now().daysInMonth).fill().map(
                                        (d, i) => DateTime.fromObject({day: i+1})
                                    )
                                    .filter(d => d.weekday == 3) // wednesdays
                                    .slice(-4) // last four of month
                                    .map(d => d.day) // as calendar days

const convertDate = (dateStr, idate) =>  {
    if (!dateStr) return null
    if (/^\d{1,2}\/\d{1,2}$/.test(dateStr)) {
        if (idate && new Date(idate) != "Invalid Date") {
            dateStr += `/${new Date(idate).getFullYear()}`

        } else {
            dateStr += `/${new Date().getFullYear()}`
        }
    }
    return new Date(dateStr) == "Invalid Date" ? null : new Date(dateStr)
}

const getDateYYYYMMDD = _ => DateTime.now().toFormat('yyyyMMdd')

function formatDateToYYYYMMDD(date) {
    date = new Date(date)
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0'); // Months are 0-based in JavaScript
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}${mm}${dd}`;
}

function getCurrentFormattedDate() {
    let dateStr = new Date().toUTCString();
    dateStr = dateStr.replace(/^[^,]+, /, '').replace(' UTC', ' GMT');
    return dateStr;
}

function getCurrentYear() {
    return new Date().getFullYear();
}


function normalizeDateRange(dates) {
    const { start_date, end_date } = dates;
  
    if (start_date && end_date) {
      // Parse the dates to Date objects
      const startDate = new Date(start_date);
      const endDate = new Date(end_date);
  
      // Compare and swap if start_date date is later than end date
      if (startDate > endDate) {
        // Swapping using destructuring assignment
        [dates.start_date, dates.end_date] = [end_date, start_date];
      }
    }
  
    return dates;
  }

  function parseDMYString(dateString) {
    if (!dateString || typeof dateString !== 'string') {
        return null;
    }

    let normalized = dateString.trim()
        .replace(/[-\s.,]+/g, '/')  
        .replace(/\/+/g, '/');     

    const formats = [
        'dd/MM/yyyy',  // 25/02/2025
        'd/M/yyyy',    // 2/3/2025
        'd/M/yy',      // 2/3/25
        'dd/MM/yy',    // 25/02/25
        'd/MM/yyyy',   // 2/02/2025
        'dd/M/yyyy',   // 25/2/2025
        'd/MM/yy',     // 2/02/25
        'dd/M/yy'      // 25/2/25
    ];

    for (let format of formats) {
        const parsedDate = DateTime.fromFormat(normalized, format, {
            zone: 'UTC'  
        });
        if (parsedDate.isValid) {
            return parsedDate.toJSDate(); 
        }
    }

    const fallback = new Date(normalized);
    if (!isNaN(fallback.getTime())) {
        const year = fallback.getFullYear();
        if (year >= 1970 && year <= 9999) {
            return fallback;
        }
    }

    return null;
}

function getDaysArray(startDate, endDate) {
    const dateArray = [];
    let currentDate = new Date(startDate);

    while (currentDate <= endDate) {
        dateArray.push(new Date(currentDate));
        currentDate.setDate(currentDate.getDate() + 1);
    }

    return dateArray;
}

function getFiscalYear(currentDate, fyStartMonth=1) {
    if (fyStartMonth == 0) {
        return currentDate.getFullYear()
    }
    // Adjust the start month to be zero-indexed for JavaScript Date objects (0-11)
    const startMonth = fyStartMonth;

    // Get the current year and month from the currentDate
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth();

    // Determine the fiscal year
    let fiscalYear;
    if (currentMonth >= startMonth) {
        // If the current month is after the fiscal year starts, it's still the same year
        fiscalYear = currentYear;
    } else {
        // If the current month is before the fiscal year starts, it must be the previous year
        fiscalYear = currentYear - 1;
    }

    return fiscalYear;
}

function getFiscalYearMonths(fyStartMonth, fiscalYear) {
    // Ensure fyStartMonth is within the valid range (1-12)
    if (fyStartMonth < 0 || fyStartMonth > 11) {
        throw new Error("Invalid fiscal start month. It must be between 1 and 12.");
    }

    const dates = [];
    // Adjust the start month to zero-index for JavaScript Date objects (0-11)
    const startMonthIndex = fyStartMonth;

    // Loop to add the first of each month for one year
    for (let i = 0; i < 12; i++) {
        const month = (startMonthIndex + i) % 12;
        const yearAdjust = (startMonthIndex + i) >= 12 ? 1 : 0; // Adjust year after December
        const date = new Date(fiscalYear + yearAdjust, month, 1);
        dates.push(date);
    }

    return dates;
}

const getMonthName = (n) => ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][n % 12]

const getRunMonthDate = period => {
    // Validate input
    if (period !== "current" && period !== "previous") {
        throw new Error("Parameter must be 'current' or 'previous'");
    }

    const today = new Date();
    const currentDate = today.getDate();
    
    // Determine the offset for the "current" month
    const monthOffset = currentDate >= 15 ? 1 : 2;
    
    // Calculate the "current" month
    const currentMonthDate = new Date(today.getFullYear(), today.getMonth() - monthOffset, 1);
    
    if (period === "current") {
        return currentMonthDate;
    }
    
    // Calculate the "previous" month (one month before the "current" month)
    return new Date(currentMonthDate.getFullYear(), currentMonthDate.getMonth() - 1, 1);
}

function formatMonthYear(date) {
    if (!(date instanceof Date) || isNaN(date)) {
        throw new Error("Input must be a valid Date object");
    }
    
    const month = date.getMonth() + 1; // getMonth() returns 0-11, so add 1
    const year = date.getFullYear() % 100; // Get last two digits of year
    return `${month}/${year < 10 ? '0' + year : year}`; // Ensure year is two digits
}

module.exports = {
    olderThanDays,
    getWednesdaysThisMonth,
    convertDate,
    formatDateToYYYYMMDD,
    getDateYYYYMMDD,
    getCurrentFormattedDate,
    normalizeDateRange,
    parseDMYString,
    getDaysArray,
    monthDiff,
    getFiscalYear,
    getMonthName,
    getFiscalYearMonths,
    getCurrentYear,
    getRunMonthDate,
    formatMonthYear
}