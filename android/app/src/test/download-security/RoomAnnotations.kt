// Standalone JVM harness only: Room's annotations have no runtime behavior under test.
package androidx.room
annotation class Entity(val tableName: String)
@Target(AnnotationTarget.FIELD, AnnotationTarget.PROPERTY_GETTER)
annotation class PrimaryKey
