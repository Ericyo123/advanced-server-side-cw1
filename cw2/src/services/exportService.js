const axios = require('axios');
const PDFDocument = require('pdfkit');
require('dotenv').config();

const CW1_API = process.env.CW1_API_BASE || 'http://localhost:3001/api/v1';
const API_KEY = process.env.CW1_API_KEY;

const client = axios.create({
    baseURL: CW1_API,
    headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json'
    }
});

const ExportService = {

    /**
     * Fetch alumni data from CW1 API with filters for export.
     */
    getAlumniData: async (filters = {}) => {
        try {
            // Map CW2 filter names to CW1 API query params
            const params = {
                programme: filters.programme || '',
                gradYear: filters.year_from || filters.gradYear || '',
                industry: filters.industry || '',
                limit: 1000 // Export a large batch
            };

            const resp = await client.get('/alumni', { params });
            return resp.data.alumni || [];
        } catch (err) {
            console.error('Export Data Fetch Error:', err.message);
            return [];
        }
    },

    /**
     * Generates a properly formatted CSV string from the filtered alumni dataset.
     * 
     * Algorithm:
     * 1. Fetches the filtered dataset via the internal proxy.
     * 2. Maps the keys to predefined CSV headers.
     * 3. Implements an RFC 4180 compliant CSV escape function:
     *    - Fields containing commas, newlines, or double-quotes are wrapped in double-quotes.
     *    - Existing double-quotes inside fields are escaped by doubling them ("").
     * 4. Joins the rows using newline characters.
     * 
     * @param {Object} filters - Query parameters for filtering (e.g., programme, gradYear)
     * @returns {String} - Formatted CSV string.
     */
    generateCSV: async (filters = {}) => {
        const data = await ExportService.getAlumniData(filters);
        
        if (data.length === 0) {
            return 'No data found for the given filters.';
        }

        const headers = ['Name', 'Email', 'Bio'];
        
        // CSV Escaping logic
        const escapeCSV = (val) => {
            if (val === null || val === undefined) return '';
            const str = String(val);
            // If the string contains a comma, quote, or newline, it must be escaped
            if (str.includes(',') || str.includes('"') || str.includes('\n')) {
                return '"' + str.replace(/"/g, '""') + '"';
            }
            return str;
        };

        // Construct CSV rows
        const rows = data.map(row => [
            escapeCSV(row.name),
            escapeCSV(row.email),
            escapeCSV(row.bio)
        ].join(','));

        // Prepend headers and combine
        return [headers.join(','), ...rows].join('\n');
    },

    /**
     * Generates a highly formatted PDF report using PDFKit.
     * 
     * Algorithm:
     * 1. Fetches the filtered dataset via the internal proxy.
     * 2. Initializes an asynchronous Promise stream since PDFKit creates streams, not strings.
     * 3. Pipes the PDFKit document output into a Buffer array.
     * 4. Draws the document headers, timestamps, and total record counts.
     * 5. Embeds any provided Base64 chart images into the document.
     * 6. Iterates through the data array, automatically inserting page breaks (doc.addPage) 
     *    if the Y-axis cursor exceeds the page boundary (700 points).
     * 7. Resolves the Promise with a concatenated Buffer which the controller sends as the response.
     * 
     * @param {Object} filters - Query parameters for filtering
     * @param {Array} charts - Array of Base64 chart images
     * @returns {Promise<Buffer>} - Binary PDF data ready for HTTP transmission.
     */
    generatePDF: async (filters = {}, charts = []) => {
        const data = await ExportService.getAlumniData(filters);

        return new Promise((resolve, reject) => {
            const doc = new PDFDocument({ margin: 40, size: 'A4' });
            const chunks = [];

            doc.on('data', chunk => chunks.push(chunk));
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);

            // 1. Header
            const isInsights = charts && charts.length > 0;
            doc.fontSize(24).font('Helvetica-Bold').fillColor('#2d3748').text(isInsights ? 'Analytics Trends Report' : 'Alumni Directory Report', { align: 'center' });
            doc.moveDown(0.2);
            doc.fontSize(10).font('Helvetica').fillColor('#718096')
               .text(`Generated: ${new Date().toLocaleString()} | Filters: ${filters.programme || 'All'} / ${filters.gradYear || 'All'}`, { align: 'center' });
            
            doc.moveDown(1);
            doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke('#e2e8f0');
            doc.moveDown(1.5);
            
            // 2. Add Charts
            if (isInsights) {
                doc.fontSize(18).font('Helvetica-Bold').fillColor('#4a5568').text('Visual Insights', { underline: true });
                doc.moveDown(0.8);

                charts.forEach((base64, index) => {
                    try {
                        const imgData = base64.replace(/^data:image\/\w+;base64,/, "");
                        const buffer = Buffer.from(imgData, 'base64');
                        
                        // New page for every chart to ensure ZERO overlap
                        if (index > 0) doc.addPage();

                        const chartTitles = [
                            'Curriculum Skills Gap Analysis', 
                            'Employment by Industry Sector', 
                            'Most Common Job Titles', 
                            'Top Employers & Industry Impact',
                            'Historical Employment Growth (Last 6 Months)',
                            'Academic Programme Impact & Career Success'
                        ];
                        doc.fontSize(16).font('Helvetica-Bold').fillColor('#4a5568').text(chartTitles[index] || `Metric Visualization ${index + 1}`, { underline: true });
                        doc.moveDown(1.5);
                        
                        doc.image(buffer, {
                            fit: [500, 400],
                            align: 'center'
                        });
                        
                        doc.moveDown(2);
                    } catch (imgErr) {
                        console.error(`Error embedding chart ${index}:`, imgErr.message);
                    }
                });
                doc.addPage();
            }

            // 3. Alumni Records
            doc.fontSize(18).font('Helvetica-Bold').fillColor('#4a5568').text('Alumni Records', { underline: true });
            doc.moveDown(1);

            if (data.length === 0) {
                doc.fontSize(12).font('Helvetica').fillColor('#a0aec0').text('No records found for the selected filters.');
            } else {
                data.forEach((item, i) => {
                    if (doc.y > 720) doc.addPage();
                    
                    doc.fontSize(12).font('Helvetica-Bold').fillColor('#2d3748').text(`${i + 1}. ${item.name}`);
                    doc.fontSize(10).font('Helvetica').fillColor('#4a5568').text(`Email: ${item.email}`);
                    doc.fontSize(9).font('Helvetica-Oblique').fillColor('#718096').text(`Bio: ${item.bio || 'No bio provided.'}`);
                    doc.moveDown(0.8);
                    doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke('#f7fafc');
                    doc.moveDown(0.8);
                });
            }

            // 4. Footer
            doc.fontSize(8).fillColor('#aaa').text('© 2026 Alumni Analytics Dashboard — Secure API Client', { align: 'center', baseline: 'bottom' });
            doc.end();
        });
    }
};

module.exports = ExportService;
