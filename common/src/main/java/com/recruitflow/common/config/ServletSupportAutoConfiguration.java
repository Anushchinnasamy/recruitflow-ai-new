package com.recruitflow.common.config;

import com.recruitflow.common.exception.GlobalExceptionHandler;
import com.recruitflow.common.web.CorrelationIdFilter;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;

/**
 * Split out of CommonAutoConfiguration (Phase 9c): the class-level @ConditionalOnClass
 * here is load-bearing, not decorative. A method-level condition on an @Bean method
 * still leaves the *enclosing* class's declared methods eagerly reflected by Spring's
 * config-class parsing (JVM method-signature resolution touches every declared method's
 * param/return types, conditional or not) - on the reactive API Gateway, which
 * deliberately excludes spring-boot-starter-web so Spring Cloud Gateway's WebFlux stack
 * isn't fighting an MVC one on the same port, that resolution threw NoClassDefFoundError
 * for jakarta.servlet.Filter even though the bean method itself would've been skipped.
 * A class-level @ConditionalOnClass is evaluated via ASM metadata *before* the class is
 * ever loaded, so on a servlet-free classpath this whole class - and its servlet-typed
 * method signatures - is never touched.
 */
@AutoConfiguration
@ConditionalOnClass(name = "jakarta.servlet.Filter")
public class ServletSupportAutoConfiguration {

    @Bean
    public FilterRegistrationBean<CorrelationIdFilter> correlationIdFilter() {
        FilterRegistrationBean<CorrelationIdFilter> registration =
            new FilterRegistrationBean<>(new CorrelationIdFilter());
        registration.setOrder(Integer.MIN_VALUE);
        return registration;
    }

    @Bean
    public GlobalExceptionHandler globalExceptionHandler() {
        return new GlobalExceptionHandler();
    }
}
