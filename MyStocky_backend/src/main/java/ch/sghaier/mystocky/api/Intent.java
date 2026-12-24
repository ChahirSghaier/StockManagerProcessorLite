package ch.sghaier.mystocky.api;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Declares the business intent of an API endpoint.
 *
 * <p>Every controller endpoint method should carry this annotation
 * so that intent becomes a verifiable property of the codebase.
 *
 * <h3>Usage rules</h3>
 * <ul>
 *   <li>{@code GET} → {@link IntentType#PROJECTION}, {@link IntentType#LOOKUP},
 *       {@link IntentType#EXPORT}, {@link IntentType#ADMIN}, or {@link IntentType#SYSTEM}</li>
 *   <li>{@code POST / PUT / PATCH / DELETE} → {@link IntentType#MUTATION} or
 *       {@link IntentType#ADMIN}</li>
 *   <li>{@code GET} must never be {@link IntentType#MUTATION}</li>
 *   <li>{@code POST / PUT / PATCH / DELETE} must never be {@link IntentType#LOOKUP}
 *       or {@link IntentType#PROJECTION}</li>
 * </ul>
 *
 * @see IntentType
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
@Documented
public @interface Intent {

    IntentType value();
}
