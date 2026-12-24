package ch.sghaier.mystocky.export.generator;

import com.itextpdf.text.BaseColor;
import com.itextpdf.text.Chunk;
import com.itextpdf.text.Document;
import com.itextpdf.text.Element;
import com.itextpdf.text.Font;
import com.itextpdf.text.Paragraph;
import com.itextpdf.text.Rectangle;
import com.itextpdf.text.pdf.BaseFont;
import com.itextpdf.text.pdf.PdfPCell;
import com.itextpdf.text.pdf.PdfPTable;
import com.itextpdf.text.pdf.PdfWriter;
import com.itextpdf.text.pdf.draw.DottedLineSeparator;
import org.apache.commons.io.output.ByteArrayOutputStream;
import org.springframework.stereotype.Component;

import java.awt.FontFormatException;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

@Component
public class ThermalReceiptRenderer {
    private static final float MM_TO_PT = 72f / 25.4f;
    private static final byte[] ESC_POS_INIT = {0x1b, 0x40};
    private static final byte[] ESC_POS_FEED_AND_CUT = {0x1b, 0x64, 0x03, 0x1d, 0x56, 0x00};

    public byte[] renderPdf(ThermalReceiptContent receipt) {
        boolean rtl = receipt.rtl();
        float width = receipt.paperWidthMm() * MM_TO_PT;
        int columns = receipt.paperWidthMm() == 58 ? 32 : 46;
        int physicalLines = receipt.lines().stream().mapToInt(line -> Math.max(1, (int) Math.ceil(line.text().length() / (double) columns))).sum();
        float height = Math.max(300f, 72f + physicalLines * 13f);
        Document document = new Document(new Rectangle(width, height), 8f, 8f, 10f, 10f);
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PdfWriter.getInstance(document, out);
            document.open();
            Fonts fonts = pdfFonts(rtl);
            for (ThermalReceiptContent.Line line : receipt.lines()) {
                if (line.kind() == ThermalReceiptContent.Kind.SEPARATOR) {
                    Paragraph separator = new Paragraph(new Chunk(new DottedLineSeparator()));
                    separator.setSpacingBefore(2f);
                    separator.setSpacingAfter(4f);
                    document.add(separator);
                    continue;
                }
                PdfPTable row = new PdfPTable(1);
                row.setWidthPercentage(100);
                row.setRunDirection(rtl ? PdfWriter.RUN_DIRECTION_RTL : PdfWriter.RUN_DIRECTION_LTR);
                PdfPCell cell = new PdfPCell();
                cell.setBorder(Rectangle.NO_BORDER);
                cell.setPadding(0f);
                cell.setRunDirection(rtl ? PdfWriter.RUN_DIRECTION_RTL : PdfWriter.RUN_DIRECTION_LTR);
                Paragraph text = new Paragraph(line.text(), fontFor(line, fonts));
                text.setAlignment(alignment(line.alignment(), rtl));
                text.setSpacingAfter(switch (line.kind()) {
                    case TITLE, FOOTER, EMPHASIS -> 5f;
                    case ITEM -> 2f;
                    default -> 1f;
                });
                cell.addElement(text);
                row.addCell(cell);
                document.add(row);
            }
            document.close();
            return out.toByteArray();
        } catch (Exception exception) {
            if (document.isOpen()) document.close();
            throw new IllegalStateException("Thermal receipt PDF generation failed", exception);
        }
    }

    public byte[] renderEscPos(ThermalReceiptContent receipt) {
        int width = receipt.paperWidthMm() == 58 ? 384 : 576;
        java.awt.Font regular = awtFont("/fonts/NotoSansArabic-Regular.ttf", 0, 22, receipt.rtl());
        java.awt.Font bold = awtFont("/fonts/NotoSansArabic-Bold.ttf", 0, 22, receipt.rtl());
        List<BufferedImage> strips = new ArrayList<>();
        for (ThermalReceiptContent.Line line : receipt.lines()) {
            if (line.kind() == ThermalReceiptContent.Kind.SEPARATOR) {
                strips.add(separator(width));
                continue;
            }
            java.awt.Font font = isBold(line.kind()) ? bold : regular;
            strips.addAll(renderWrappedLine(line, font, width, receipt.rtl()));
        }

        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            out.write(ESC_POS_INIT);
            for (BufferedImage strip : strips) writeRaster(out, strip);
            out.write(ESC_POS_FEED_AND_CUT);
            return out.toByteArray();
        } catch (IOException exception) {
            throw new IllegalStateException("ESC/POS receipt generation failed", exception);
        }
    }

    private List<BufferedImage> renderWrappedLine(ThermalReceiptContent.Line line, java.awt.Font font, int width, boolean rtl) {
        BufferedImage metricsImage = new BufferedImage(1, 1, BufferedImage.TYPE_INT_RGB);
        Graphics2D metrics = metricsImage.createGraphics();
        metrics.setFont(font);
        java.awt.FontMetrics fm = metrics.getFontMetrics();
        List<String> wrapped = wrap(line.text(), fm, width - 16);
        metrics.dispose();
        List<BufferedImage> result = new ArrayList<>();
        int stripHeight = Math.max(32, font.getSize() + 12);
        for (String text : wrapped) {
            BufferedImage image = new BufferedImage(width, stripHeight, BufferedImage.TYPE_BYTE_BINARY);
            Graphics2D graphics = image.createGraphics();
            graphics.setColor(java.awt.Color.WHITE);
            graphics.fillRect(0, 0, width, stripHeight);
            graphics.setColor(java.awt.Color.BLACK);
            graphics.setFont(font);
            graphics.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
            graphics.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            int textWidth = graphics.getFontMetrics().stringWidth(text);
            int x = switch (line.alignment()) {
                case CENTER -> (width - textWidth) / 2;
                case END -> rtl ? 8 : width - textWidth - 8;
                case START -> rtl ? width - textWidth - 8 : 8;
            };
            graphics.drawString(text, Math.max(0, x), stripHeight - 8);
            graphics.dispose();
            result.add(image);
        }
        return result;
    }

    private BufferedImage separator(int width) {
        BufferedImage image = new BufferedImage(width, 12, BufferedImage.TYPE_BYTE_BINARY);
        Graphics2D graphics = image.createGraphics();
        graphics.setColor(java.awt.Color.WHITE);
        graphics.fillRect(0, 0, width, 12);
        graphics.setColor(java.awt.Color.BLACK);
        graphics.drawLine(8, 6, width - 8, 6);
        graphics.dispose();
        return image;
    }

    private void writeRaster(ByteArrayOutputStream out, BufferedImage image) throws IOException {
        int bytesPerRow = (image.getWidth() + 7) / 8;
        int height = image.getHeight();
        out.write(new byte[]{0x1d, 0x76, 0x30, 0x00,
                (byte) (bytesPerRow & 0xff), (byte) ((bytesPerRow >> 8) & 0xff),
                (byte) (height & 0xff), (byte) ((height >> 8) & 0xff)});
        for (int y = 0; y < height; y++) {
            for (int byteX = 0; byteX < bytesPerRow; byteX++) {
                int value = 0;
                for (int bit = 0; bit < 8; bit++) {
                    int x = byteX * 8 + bit;
                    if (x < image.getWidth() && image.getRGB(x, y) == java.awt.Color.BLACK.getRGB()) value |= 0x80 >> bit;
                }
                out.write(value);
            }
        }
    }

    private List<String> wrap(String text, java.awt.FontMetrics metrics, int maxWidth) {
        List<String> rows = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        for (String word : text.split("\\s+")) {
            String candidate = current.isEmpty() ? word : current + " " + word;
            if (!current.isEmpty() && metrics.stringWidth(candidate) > maxWidth) {
                rows.add(current.toString());
                current.setLength(0);
            }
            if (metrics.stringWidth(word) <= maxWidth) {
                if (!current.isEmpty()) current.append(' ');
                current.append(word);
            } else {
                StringBuilder part = new StringBuilder();
                for (int i = 0; i < word.length(); i++) {
                    if (!part.isEmpty() && metrics.stringWidth(part.toString() + word.charAt(i)) > maxWidth) {
                        rows.add(part.toString());
                        part.setLength(0);
                    }
                    part.append(word.charAt(i));
                }
                current.append(part);
            }
        }
        if (!current.isEmpty()) rows.add(current.toString());
        return rows.isEmpty() ? List.of("") : rows;
    }

    private java.awt.Font awtFont(String resourcePath, int style, int size, boolean rtl) {
        try (InputStream stream = ThermalReceiptRenderer.class.getResourceAsStream(resourcePath)) {
            if (stream == null) {
                if (rtl) throw new IOException("Arabic printer font is missing: " + resourcePath);
                return new java.awt.Font("SansSerif", style, size);
            }
            return java.awt.Font.createFont(java.awt.Font.TRUETYPE_FONT, stream).deriveFont(style, (float) size);
        } catch (IOException | FontFormatException exception) {
            throw new IllegalStateException("Thermal printer font could not be loaded", exception);
        }
    }

    private Fonts pdfFonts(boolean rtl) throws Exception {
        if (!rtl) return new Fonts(null, null);
        BaseFont regular = embeddedPdfFont("/fonts/NotoSansArabic-Regular.ttf");
        BaseFont bold = embeddedPdfFont("/fonts/NotoSansArabic-Bold.ttf");
        return new Fonts(regular, bold);
    }

    private BaseFont embeddedPdfFont(String path) throws Exception {
        try (InputStream stream = ThermalReceiptRenderer.class.getResourceAsStream(path)) {
            if (stream == null) throw new IOException("Arabic receipt font is missing: " + path);
            return BaseFont.createFont(path, BaseFont.IDENTITY_H, BaseFont.EMBEDDED, true, stream.readAllBytes(), null);
        }
    }

    private Font fontFor(ThermalReceiptContent.Line line, Fonts fonts) {
        boolean bold = isBold(line.kind());
        float size = switch (line.kind()) {
            case TITLE -> 10f;
            case EMPHASIS -> 8.5f;
            case FOOTER -> 8f;
            default -> 7f;
        };
        BaseColor color = line.kind() == ThermalReceiptContent.Kind.EMPHASIS ? new BaseColor(5, 96, 69) : BaseColor.BLACK;
        return fonts.regular() != null
                ? new Font(bold ? fonts.bold() : fonts.regular(), size, Font.NORMAL, color)
                : new Font(bold ? Font.FontFamily.HELVETICA : Font.FontFamily.HELVETICA, size, bold ? Font.BOLD : Font.NORMAL, color);
    }

    private boolean isBold(ThermalReceiptContent.Kind kind) {
        return kind == ThermalReceiptContent.Kind.TITLE || kind == ThermalReceiptContent.Kind.ITEM
                || kind == ThermalReceiptContent.Kind.EMPHASIS || kind == ThermalReceiptContent.Kind.FOOTER;
    }

    private int alignment(ThermalReceiptContent.Alignment alignment, boolean rtl) {
        return switch (alignment) {
            case CENTER -> Element.ALIGN_CENTER;
            case START -> rtl ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT;
            case END -> rtl ? Element.ALIGN_LEFT : Element.ALIGN_RIGHT;
        };
    }

    private record Fonts(BaseFont regular, BaseFont bold) {}
}
