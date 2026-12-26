package com.recruitflow.matching.vector;

/**
 * pgvector accepts a bracketed literal like "[0.1,-0.2,0.3]" cast to ::vector. Built with
 * Float.toString() (always culture-invariant) rather than String.format(), which would
 * use the JVM's default locale and silently emit "0,1" instead of "0.1" on a comma-decimal
 * locale - breaking the cast with no obvious error at the call site.
 */
public final class VectorFormat {

    private VectorFormat() {
    }

    public static String toLiteral(float[] vector) {
        StringBuilder sb = new StringBuilder(vector.length * 8 + 2);
        sb.append('[');
        for (int i = 0; i < vector.length; i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append(Float.toString(vector[i]));
        }
        sb.append(']');
        return sb.toString();
    }
}
