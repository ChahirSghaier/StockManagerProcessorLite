package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.domain.entity.ProductImageJpa;
import ch.sghaier.mystocky.dto.produit.ProduitImageResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.produit.IProduitImageService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.List;
import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/api/produits/{prod_id}/images")
@RequiredArgsConstructor
@Slf4j
public class ProduitImageController {

    private final IProduitImageService produitImageService;
    private final CurrentUserProvider currentUserProvider;

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Intent(IntentType.MUTATION)
    public ResponseEntity<List<ProduitImageResponse>> upload(
            @PathVariable("prod_id") String productId,
            @RequestParam("files") List<MultipartFile> files
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        List<ProduitImageResponse> uploaded = produitImageService.uploadImages(productId, files, userId);
        return ResponseEntity.status(HttpStatus.CREATED).body(uploaded);
    }

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<List<ProduitImageResponse>> list(@PathVariable("prod_id") String productId) {
        return ResponseEntity.ok(produitImageService.listImages(productId));
    }

    @GetMapping("/{image_id}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<ByteArrayResource> download(
            @PathVariable("prod_id") String productId,
            @PathVariable("image_id") Long imageId
    ) {
        ProductImageJpa image = produitImageService.getImage(productId, imageId);

        MediaType mediaType = MediaType.APPLICATION_OCTET_STREAM;
        if (image.getContentType() != null && !image.getContentType().isBlank()) {
            try {
                mediaType = MediaType.parseMediaType(image.getContentType());
            } catch (Exception ex) {
                log.debug("Content-Type image invalide pour produit {} image {}: {}",
                        productId, imageId, image.getContentType(), ex);
            }
        }

        ByteArrayResource resource = new ByteArrayResource(image.getData() != null ? image.getData() : new byte[0]);
        String fileName = image.getFileName() != null && !image.getFileName().isBlank()
                ? image.getFileName()
                : "image";

        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(30, TimeUnit.DAYS).cachePrivate())
                .eTag("\"" + image.getId() + "-" + image.getSizeBytes() + "\"")
                .contentType(mediaType)
                .contentLength(image.getSizeBytes())
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.inline().filename(fileName).build().toString())
                .body(resource);
    }

    @GetMapping("/{image_id}/thumbnail")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<ByteArrayResource> thumbnail(
            @PathVariable("prod_id") String productId,
            @PathVariable("image_id") Long imageId,
            @RequestParam(defaultValue = "260") int size
    ) {
        ProductImageJpa image = produitImageService.getImage(productId, imageId);
        ThumbnailPayload thumbnail = createThumbnail(image, size);
        ByteArrayResource resource = new ByteArrayResource(thumbnail.bytes());

        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(30, TimeUnit.DAYS).cachePrivate())
                .eTag("\"" + image.getId() + "-" + image.getSizeBytes() + "-thumb-" + thumbnail.bytes().length + "\"")
                .contentType(MediaType.parseMediaType(thumbnail.contentType()))
                .contentLength(thumbnail.bytes().length)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.inline().filename("thumb-" + safeFileName(image)).build().toString())
                .body(resource);
    }

    @DeleteMapping("/{image_id}")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<Void> delete(
            @PathVariable("prod_id") String productId,
            @PathVariable("image_id") Long imageId
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        produitImageService.deleteImage(productId, imageId, userId);
        return ResponseEntity.noContent().build();
    }

    private ThumbnailPayload createThumbnail(ProductImageJpa image, int requestedSize) {
        byte[] original = image.getData() != null ? image.getData() : new byte[0];
        int targetSize = Math.max(96, Math.min(requestedSize, 520));

        try {
            BufferedImage source = ImageIO.read(new ByteArrayInputStream(original));
            if (source == null || source.getWidth() <= targetSize && source.getHeight() <= targetSize) {
                return new ThumbnailPayload(original, resolveContentType(image));
            }

            double ratio = Math.min((double) targetSize / source.getWidth(), (double) targetSize / source.getHeight());
            int width = Math.max(1, (int) Math.round(source.getWidth() * ratio));
            int height = Math.max(1, (int) Math.round(source.getHeight() * ratio));

            BufferedImage output = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
            Graphics2D graphics = output.createGraphics();
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            graphics.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            graphics.setColor(Color.WHITE);
            graphics.fillRect(0, 0, width, height);
            graphics.drawImage(source, 0, 0, width, height, null);
            graphics.dispose();

            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            ImageIO.write(output, "jpg", buffer);
            return new ThumbnailPayload(buffer.toByteArray(), MediaType.IMAGE_JPEG_VALUE);
        } catch (Exception ex) {
            log.debug("Generation thumbnail impossible pour image {}: fallback original", image.getId(), ex);
            return new ThumbnailPayload(original, resolveContentType(image));
        }
    }

    private String resolveContentType(ProductImageJpa image) {
        if (image.getContentType() == null || image.getContentType().isBlank()) {
            return MediaType.APPLICATION_OCTET_STREAM_VALUE;
        }
        return image.getContentType();
    }

    private String safeFileName(ProductImageJpa image) {
        return image.getFileName() != null && !image.getFileName().isBlank()
                ? image.getFileName()
                : "image.jpg";
    }

    private record ThumbnailPayload(byte[] bytes, String contentType) {}
}
