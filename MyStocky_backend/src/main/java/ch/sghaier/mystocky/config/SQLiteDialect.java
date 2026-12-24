package ch.sghaier.mystocky.config;

import org.hibernate.boot.Metadata;
import org.hibernate.boot.model.relational.SqlStringGenerationContext;
import org.hibernate.dialect.identity.IdentityColumnSupport;
import org.hibernate.dialect.identity.IdentityColumnSupportImpl;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import org.hibernate.annotations.OnDeleteAction;
import org.hibernate.mapping.Column;
import org.hibernate.mapping.Constraint;
import org.hibernate.mapping.ForeignKey;
import org.hibernate.mapping.Table;
import org.hibernate.tool.schema.internal.StandardTableExporter;
import org.hibernate.tool.schema.spi.Exporter;

public class SQLiteDialect extends org.hibernate.community.dialect.SQLiteDialect {

    @Override
    public boolean supportsExpectedLobUsagePattern() {
        return false;
    }

    @Override
    public boolean getDefaultUseGetGeneratedKeys() {
        return false;
    }

    @Override
    public boolean supportsInsertReturningGeneratedKeys() {
        return true;
    }

    @Override
    public boolean hasAlterTable() {
        return false;
    }

    @Override
    public boolean dropConstraints() {
        return false;
    }

    @Override
    public Exporter<Constraint> getUniqueKeyExporter() {
        return new Exporter<>() {
            @Override
            public String[] getSqlCreateStrings(Constraint constraint, Metadata metadata, SqlStringGenerationContext context) {
                String tableName = constraint.getTable().getName();
                String indexName = constraint.getName();
                String[] columnNames = constraint.getColumns().stream()
                    .map(column -> column.getName())
                    .toArray(String[]::new);

                String columns = String.join(", ", columnNames);
                return new String[]{"create unique index if not exists " + indexName + " on " + tableName + " (" + columns + ")"};
            }

            @Override
            public String[] getSqlDropStrings(Constraint constraint, Metadata metadata, SqlStringGenerationContext context) {
                return new String[]{"drop index if exists " + constraint.getName()};
            }
        };
    }

    @Override
    public Exporter<Table> getTableExporter() {
        return new StandardTableExporter(this) {
            @Override
            public String[] getSqlCreateStrings(Table table, Metadata metadata, SqlStringGenerationContext context) {
                String[] baseCreateStrings = super.getSqlCreateStrings(table, metadata, context);
                if (baseCreateStrings == null || baseCreateStrings.length == 0) {
                    return baseCreateStrings;
                }

                List<String> foreignKeys = new ArrayList<>();
                Iterator<ForeignKey> iterator = table.getForeignKeyIterator();
                while (iterator.hasNext()) {
                    ForeignKey foreignKey = iterator.next();
                    if (!foreignKey.isCreationEnabled() || !foreignKey.isPhysicalConstraint()) {
                        continue;
                    }

                    String[] foreignKeyColumns = foreignKey.getColumns().stream()
                        .map(Column::getName)
                        .toArray(String[]::new);

                    String[] primaryKeyColumns = foreignKey.getReferencedColumns().stream()
                        .map(Column::getName)
                        .toArray(String[]::new);

                    String foreignKeySql = getAddForeignKeyConstraintString(
                        foreignKey.getName(),
                        foreignKeyColumns,
                        foreignKey.getReferencedTable().getName(),
                        primaryKeyColumns,
                        foreignKey.isReferenceToPrimaryKey()
                    );
                    if (foreignKey.isCascadeDeleteEnabled()
                        || foreignKey.getOnDeleteAction() == OnDeleteAction.CASCADE) {
                        foreignKeySql += " on delete cascade";
                    }
                    foreignKeys.add(foreignKeySql);
                }

                if (foreignKeys.isEmpty()) {
                    return baseCreateStrings;
                }

                String createStatement = baseCreateStrings[0];
                int insertionPoint = createStatement.lastIndexOf(")");
                if (insertionPoint < 0) {
                    return baseCreateStrings;
                }

                StringBuilder builder = new StringBuilder(createStatement);
                builder.insert(insertionPoint, ", " + String.join(", ", foreignKeys));
                baseCreateStrings[0] = builder.toString();
                return baseCreateStrings;
            }
        };
    }

    @Override
    public Exporter<ForeignKey> getForeignKeyExporter() {
        return new Exporter<>() {
            @Override
            public String[] getSqlCreateStrings(ForeignKey foreignKey, Metadata metadata, SqlStringGenerationContext context) {
                return new String[0];
            }

            @Override
            public String[] getSqlDropStrings(ForeignKey foreignKey, Metadata metadata, SqlStringGenerationContext context) {
                return new String[0];
            }
        };
    }

    @Override
    public String getAddForeignKeyConstraintString(
        String constraintName,
        String[] foreignKeyColumns,
        String referencedTable,
        String[] primaryKeyColumns,
        boolean referencesPrimaryKey
    ) {
        StringBuilder builder = new StringBuilder();
        if (constraintName != null && !constraintName.isBlank()) {
            builder.append("constraint ").append(constraintName).append(" ");
        }
        builder.append("foreign key (")
            .append(String.join(", ", foreignKeyColumns))
            .append(") references ")
            .append(referencedTable);
        if (primaryKeyColumns != null && primaryKeyColumns.length > 0) {
            builder.append(" (").append(String.join(", ", primaryKeyColumns)).append(")");
        }
        return builder.toString();
    }

    @Override
    public IdentityColumnSupport getIdentityColumnSupport() {
        return new IdentityColumnSupportImpl() {
            @Override
            public boolean supportsIdentityColumns() {
                return true;
            }

            @Override
            public boolean hasDataTypeInIdentityColumn() {
                return false;
            }

            @Override
            public String getIdentityColumnString(int type) {
                return "integer";
            }

            @Override
            public String getIdentitySelectString(String table, String column, int type) {
                return "select last_insert_rowid()";
            }
        };
    }
}
